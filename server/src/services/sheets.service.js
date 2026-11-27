import { google } from 'googleapis';
import { env } from '../config/env.js';
import Registration from '../models/Registration.js';
import Event from '../models/Event.js';
import User from '../models/User.js';
import Team from '../models/Team.js';
import Payment from '../models/Payment.js';
import { withBackoff } from '../utils/async.js';

const auth = new google.auth.JWT({ email: env.sa.email, key: env.sa.key, scopes: ['https://www.googleapis.com/auth/spreadsheets'] });
const sheets = () => google.sheets({ version: 'v4', auth });
export const TABS = {
  solo: { name: 'Solo_Registrations', head: ['Reg ID', 'Timestamp', 'Name', 'USN', 'Dept & Sem', 'Email', 'Phone', 'Payment Status', 'Transaction ID', 'Amount', 'Check-In Status', 'Check-In Time'] },
  team: { name: 'Team_Registrations', head: ['Team ID', 'Team Name', 'Track', 'Team Size', 'Leader Name & USN', 'Leader Phone', 'Member 2', 'Member 3', 'Member 4', 'Member 5', 'Payment Mode', 'Transaction ID', 'Lock Status', 'Checked-In Count'] },
  flat: { name: 'Team_Flat_Roster', head: ['Team ID', 'Team Name', 'Reg ID', 'Name', 'USN', 'Dept & Sem', 'Email', 'Phone', 'Role', 'Check-In Status', 'Check-In Time'] },
};
const col = (n) => String.fromCharCode(65 + n);   // A..Z (all tabs < 26 columns)

// Creates missing tabs + header rows. Safe to call repeatedly.
export async function ensureTabs(sheetId) {
  const api = sheets();
  const meta = await withBackoff(() => api.spreadsheets.get({ spreadsheetId: sheetId }));
  const have = new Set(meta.data.sheets.map(s => s.properties.title));
  const add = Object.values(TABS).filter(t => !have.has(t.name));
  if (add.length) await withBackoff(() => api.spreadsheets.batchUpdate({ spreadsheetId: sheetId, requestBody: { requests: add.map(t => ({ addSheet: { properties: { title: t.name } } })) } }));
  for (const t of add) await withBackoff(() => api.spreadsheets.values.update({ spreadsheetId: sheetId, range: `${t.name}!A1`, valueInputOption: 'RAW', requestBody: { values: [t.head] } }));
}
// append() returns the updated range, from which we read the exact row number => stored for later in-place updates
async function appendRow(sheetId, tab, values) {
  const r = await withBackoff(() => sheets().spreadsheets.values.append({ spreadsheetId: sheetId, range: `${tab}!A1`, valueInputOption: 'USER_ENTERED', insertDataOption: 'INSERT_ROWS', requestBody: { values: [values] } }));
  return rowNum(r.data.updates.updatedRange);
}
const rowNum = (range) => Number(/(\d+)(?::[A-Z]+\d+)?$/.exec(range)[1]);

export async function appendRegistrationRows(regId) {
  const reg = await Registration.findById(regId);
  if (!reg || reg.status !== 'CONFIRMED' || reg.syncedToSheet) return;                  // DB is truth; only confirmed rows; idempotent
  const ev = await Event.findById(reg.eventId).lean(); if (!ev?.googleSheetId) return;
  await ensureTabs(ev.googleSheetId);
  const user = await User.findById(reg.userId).lean();
  const pay = await Payment.findOne({ status: 'CAPTURED', ...(reg.teamId ? { teamId: reg.teamId } : { registrationId: reg._id }) }).lean();
  const claim = await Registration.findOneAndUpdate({ _id: reg._id, syncedToSheet: false }, { $set: { syncedToSheet: true } });   // claim: prevents double rows on concurrent triggers
  if (!claim) return;
  try {
    const dept = `${user.branch || ''} / Sem ${user.semester || '-'}`;
    if (!reg.teamId) {
      const row = await appendRow(ev.googleSheetId, TABS.solo.name, [String(reg._id), new Date(reg.createdAt).toISOString(), user.fullName, user.usn, dept, user.email, user.phoneNumber, ev.fee ? (pay ? 'PAID' : 'PENDING') : 'FREE', pay?.utr || '', pay ? pay.amount / 100 : 0, 'Not Checked-In', '']);
      await Registration.updateOne({ _id: reg._id }, { sheetRowNumber: row });
    } else {
      const team = await Team.findById(reg.teamId).lean();
      const members = await User.find({ _id: { $in: team.members.map(m => m.userId) } }).lean();
      const leader = members.find(m => String(m._id) === String(team.leaderId));
      const others = members.filter(m => m !== leader).map(m => `${m.fullName} (${m.usn})`);
      if (!team.sheetRow) {                                                                // team row once per team
        const teamClaim = await Team.findOneAndUpdate({ _id: team._id, sheetRow: { $exists: false } }, { $set: { sheetRow: -1 } });
        if (teamClaim) { const row = await appendRow(ev.googleSheetId, TABS.team.name, [String(team._id), team.teamName, team.track || '', members.length, `${leader.fullName} (${leader.usn})`, leader.phoneNumber, ...others.concat(['', '', '', '']).slice(0, 4), team.paymentMode, pay?.utr || '', team.lockStatus, 0]); await Team.updateOne({ _id: team._id }, { sheetRow: row }); }
      }
      const row = await appendRow(ev.googleSheetId, TABS.flat.name, [String(team._id), team.teamName, String(reg._id), user.fullName, user.usn, dept, user.email, user.phoneNumber, String(user._id) === String(team.leaderId) ? 'Leader' : 'Member', 'Not Checked-In', '']);
      await Registration.updateOne({ _id: reg._id }, { flatRowNumber: row });
    }
  } catch (e) { await Registration.updateOne({ _id: reg._id }, { syncedToSheet: false }); throw e; }   // release claim so retry/Re-Sync can pick it up
}
// Scan at the gate -> update exactly the stored row
export async function updateCheckInRow(regId, checkpoint, at) {
  const reg = await Registration.findById(regId).lean(); if (!reg?.syncedToSheet) return;
  const ev = await Event.findById(reg.eventId).lean(); if (!ev?.googleSheetId) return;
  const stamp = at.toLocaleString('en-IN'); const api = sheets();
  const status = `Checked-In (${checkpoint})`;
  if (!reg.teamId && reg.sheetRowNumber) {
    await withBackoff(() => api.spreadsheets.values.update({ spreadsheetId: ev.googleSheetId, range: `${TABS.solo.name}!K${reg.sheetRowNumber}:L${reg.sheetRowNumber}`, valueInputOption: 'RAW', requestBody: { values: [[status, stamp]] } }));
  } else if (reg.flatRowNumber) {
    await withBackoff(() => api.spreadsheets.values.update({ spreadsheetId: ev.googleSheetId, range: `${TABS.flat.name}!J${reg.flatRowNumber}:K${reg.flatRowNumber}`, valueInputOption: 'RAW', requestBody: { values: [[status, stamp]] } }));
    const team = await Team.findById(reg.teamId).lean();
    if (team?.sheetRow > 0) {
      const count = await Registration.countDocuments({ teamId: reg.teamId, 'checkpoints.0': { $exists: true } });
      await withBackoff(() => api.spreadsheets.values.update({ spreadsheetId: ev.googleSheetId, range: `${TABS.team.name}!N${team.sheetRow}`, valueInputOption: 'RAW', requestBody: { values: [[count]] } }));
    }
  }
}
// Organizer "Re-Sync Sheet": push every unsynced CONFIRMED record, rebuilding rows from MongoDB
export async function resyncEvent(eventId, { rebuild = false } = {}) {
  const ev = await Event.findById(eventId); if (!ev?.googleSheetId) throw new Error('No Google Sheet linked');
  await ensureTabs(ev.googleSheetId);
  if (rebuild) {                                          // wipe data rows (keep header) then re-push everything
    const api = sheets();
    for (const t of Object.values(TABS)) await withBackoff(() => api.spreadsheets.values.clear({ spreadsheetId: ev.googleSheetId, range: `${t.name}!A2:Z` }));
    await Registration.updateMany({ eventId, status: 'CONFIRMED' }, { $set: { syncedToSheet: false }, $unset: { sheetRowNumber: 1, flatRowNumber: 1 } });
    await Team.updateMany({ eventId }, { $unset: { sheetRow: 1 } });
  }
  const pending = await Registration.find({ eventId, status: 'CONFIRMED', syncedToSheet: false }).sort({ createdAt: 1 }).select('_id').lean();
  let ok = 0, failed = 0;
  for (const r of pending) { try { await appendRegistrationRows(r._id); ok++; } catch { failed++; } }   // sequential => respects Sheets write quotas
  // replay check-ins that happened before rows existed
  const checked = await Registration.find({ eventId, syncedToSheet: true, 'checkpoints.0': { $exists: true } }).lean();
  for (const r of checked) { const last = r.checkpoints.at(-1); await updateCheckInRow(r._id, last.name, last.at).catch(() => {}); }
  return { pushed: ok, failed, total: pending.length, sheetUrl: `https://docs.google.com/spreadsheets/d/${ev.googleSheetId}` };
}

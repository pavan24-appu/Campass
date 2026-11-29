import Registration from '../models/Registration.js';
import Event from '../models/Event.js';
import User from '../models/User.js';
import Team from '../models/Team.js';
import { verifyQr } from '../utils/crypto.js';
import { enqueue } from '../utils/queue.js';
import { updateCheckInRow } from './sheets.service.js';

// Returns { result: 'OK'|'ALREADY_USED'|'INVALID'|'NOT_CONFIRMED'|'WRONG_EVENT', ...display }
export async function scanPass({ token, checkpoint, volunteer, eventId }) {
  let p; try { p = verifyQr(token); } catch { return { result: 'INVALID', reason: 'Bad signature – forged or corrupted pass' }; }
  const reg0 = await Registration.findById(p.r);
  if (!reg0 || String(reg0.userId) !== p.u || String(reg0.eventId) !== p.e || String(reg0.teamId || '') !== String(p.t || '')) return { result: 'INVALID', reason: 'Pass does not match records' };
  if (eventId && String(eventId) !== p.e) return { result: 'WRONG_EVENT', reason: 'This pass is for a different event' };
  if (reg0.status !== 'CONFIRMED') return { result: 'NOT_CONFIRMED', reason: `Registration is ${reg0.status}` };
  const ev = await Event.findById(p.e).lean();
  if (volunteer.role === 'ORGANIZER' && String(ev.organizerId) !== String(volunteer._id)) return { result: 'INVALID', reason: 'Not your event' };
  if (!ev.checkpoints.includes(checkpoint)) return { result: 'INVALID', reason: 'Unknown checkpoint' };

  // Atomic first-scan-wins per checkpoint: the $elemMatch/$ne guard makes a forwarded screenshot lose the race deterministically.
  const now = new Date();
  const won = await Registration.findOneAndUpdate(
    { _id: reg0._id, status: 'CONFIRMED', checkpoints: { $not: { $elemMatch: { name: checkpoint } } } },
    { $push: { checkpoints: { name: checkpoint, at: now, volunteerId: volunteer._id, volunteerName: volunteer.fullName } } }, { new: true });
  const user = await User.findById(p.u).select('fullName usn branch photoUrl').lean();
  const team = p.t ? await Team.findById(p.t).select('teamName assignedTable').lean() : null;
  const card = { name: user.fullName, usn: user.usn, branch: user.branch, photoUrl: user.photoUrl, teamName: team?.teamName, table: team?.assignedTable, checkpoint };
  if (!won) {
    const first = reg0.checkpoints.find(c => c.name === checkpoint) || (await Registration.findById(reg0._id)).checkpoints.find(c => c.name === checkpoint);
    return { result: 'ALREADY_USED', ...card, firstScanAt: first?.at, firstScanBy: first?.volunteerName };
  }
  enqueue('sheet-checkin', () => updateCheckInRow(won._id, checkpoint, now));      // live Sheet update, off the hot path
  return { result: 'OK', ...card, at: now };
}
export async function checkpointLog(eventId, limit = 100) {
  const regs = await Registration.find({ eventId, 'checkpoints.0': { $exists: true } }).populate('userId', 'fullName usn').select('checkpoints userId').lean();
  return regs.flatMap(r => r.checkpoints.map(c => ({ ...c, name: c.name, student: r.userId.fullName, usn: r.userId.usn }))).sort((a, b) => b.at - a.at).slice(0, limit);
}

import { z } from 'zod';
import Event from '../models/Event.js';
import Team from '../models/Team.js';
import Registration from '../models/Registration.js';
import User from '../models/User.js';
import { inviteCode } from '../utils/crypto.js';
import { HttpError } from '../utils/async.js';
import { lockSeat, releaseSeat, confirmRegistration, postConfirmEffects, LOCK_MS, REVIEW_MS } from '../services/registration.service.js';
import { confirmTeam } from '../services/payment.service.js';

const needPassport = (u) => { const missing = [!u.phoneNumber && 'phoneNumber', u.isInternal && !u.usn && 'usn'].filter(Boolean); if (missing.length) throw new HttpError(422, 'Complete your passport first', { code: 'PROFILE_INCOMPLETE', extra: { missing } }); };
async function inTeamAlready(eventId, userId) { return Team.exists({ eventId, 'members.userId': userId }); }
async function teamEvent(eventId) {
  const e = await Event.findById(eventId);
  if (!e || e.approvalStatus !== 'APPROVED' || e.type === 'SOLO') throw new HttpError(404, 'Team event not found');
  if (!e.registrationOpen) throw new HttpError(409, 'Registration closed');
  return e;
}
// POST /api/teams { eventId, teamName, paymentMode?, savedSquadId? }
export async function createTeam(req, res) {
  const b = z.object({ eventId: z.string().length(24), teamName: z.string().min(2).max(40), paymentMode: z.enum(['LEADER_PAY', 'SPLIT_PAY']).optional(), track: z.string().optional(), savedSquadId: z.string().optional() }).parse(req.body);
  needPassport(req.user); const ev = await teamEvent(b.eventId);
  if (await inTeamAlready(ev._id, req.user._id)) throw new HttpError(409, 'You are already in a team for this event');
  const mode = b.paymentMode || ev.paymentModes[0] || 'LEADER_PAY';
  if (ev.fee > 0 && !ev.paymentModes.includes(mode)) throw new HttpError(400, 'Payment mode not offered');
  let team;
  for (let i = 0; i < 5 && !team; i++) { try { team = await Team.create({ eventId: ev._id, teamName: b.teamName, inviteCode: inviteCode(), leaderId: req.user._id, members: [{ userId: req.user._id }], minSize: ev.minTeamSize, maxSize: ev.maxTeamSize, paymentMode: mode, track: b.track }); } catch (e) { if (e.code === 11000 && /teamName/.test(e.message)) throw new HttpError(409, 'Team name taken'); if (e.code !== 11000) throw e; } }
  // Saved squad: invite (not force-add) – returns the member list so the UI can send invite links
  let squad; if (b.savedSquadId) squad = req.user.savedSquads.id(b.savedSquadId);
  res.status(201).json({ team, joinUrl: `${process.env.PUBLIC_BASE_URL}/join/${team.inviteCode}`, squad });
}
// GET /api/teams/invite/:code – the single confirmation card
export async function previewInvite(req, res) {
  const t = await Team.findOne({ inviteCode: req.params.code.toUpperCase() }).populate('leaderId', 'fullName').lean();
  if (!t) throw new HttpError(404, 'Invalid invite code');
  const ev = await Event.findById(t.eventId).select('title startTime venue fee').lean();
  res.json({ team: { teamName: t.teamName, leader: t.leaderId.fullName, size: t.members.length, maxSize: t.maxSize, locked: t.lockStatus !== 'OPEN' }, event: ev });
}
// POST /api/teams/join { code }  – atomic push guarded by size + lock + not-already-member
export async function joinTeam(req, res) {
  const { code } = z.object({ code: z.string().length(6) }).parse(req.body);
  needPassport(req.user);
  const t0 = await Team.findOne({ inviteCode: code.toUpperCase() }); if (!t0) throw new HttpError(404, 'Invalid invite code');
  await teamEvent(t0.eventId);
  if (await inTeamAlready(t0.eventId, req.user._id)) throw new HttpError(409, 'You are already in a team for this event');
  const t = await Team.findOneAndUpdate(
    { _id: t0._id, lockStatus: 'OPEN', $expr: { $lt: [{ $size: '$members' }, '$maxSize'] }, 'members.userId': { $ne: req.user._id } },
    { $push: { members: { userId: req.user._id } } }, { new: true });
  if (!t) throw new HttpError(409, 'Team is full or locked');
  res.json({ team: t });
}
export async function leaveTeam(req, res) {
  const t = await Team.findOneAndUpdate({ _id: req.params.id, lockStatus: 'OPEN', leaderId: { $ne: req.user._id }, 'members.userId': req.user._id }, { $pull: { members: { userId: req.user._id } } }, { new: true });
  if (!t) throw new HttpError(409, 'Cannot leave (locked, or you are the leader)'); res.json({ team: t });
}
// POST /api/teams/:id/checkout  – leader locks in. Needs members >= minSize. Takes ONE team slot atomically, then opens payment.
export async function checkout(req, res) {
  const team = await Team.findOne({ _id: req.params.id, leaderId: req.user._id });
  if (!team) throw new HttpError(404, 'Team not found');
  const ev = await teamEvent(team.eventId);
  if (team.members.length < ev.minTeamSize) throw new HttpError(409, `Add ${ev.minTeamSize - team.members.length} more member(s) to continue`, { code: 'BELOW_MIN' });
  const claimed = await Team.findOneAndUpdate({ _id: team._id, lockStatus: 'OPEN' }, { $set: { lockStatus: 'CHECKOUT' } }, { new: true });
  if (!claimed) throw new HttpError(409, 'Checkout already started');
  const seat = await lockSeat(ev._id);                                   // team slot
  if (!seat) { await Team.updateOne({ _id: team._id }, { lockStatus: 'OPEN' }); throw new HttpError(409, 'No team slots left', { code: 'FULL' }); }
  const lockExpiresAt = new Date(Date.now() + (claimed.paymentMode === 'SPLIT_PAY' ? REVIEW_MS : LOCK_MS));   // split pay needs more time
  try {
    await Team.updateOne({ _id: team._id }, { $set: { 'members.$[].paid': false } });
    for (const m of claimed.members) {
      await Registration.findOneAndUpdate({ eventId: ev._id, userId: m.userId, status: { $in: ['CANCELLED'] } }, { $set: { teamId: team._id, status: ev.fee > 0 ? 'PENDING_PAYMENT' : 'CONFIRMED', lockExpiresAt } }, { upsert: false });
      if (!(await Registration.exists({ eventId: ev._id, userId: m.userId, status: { $ne: 'CANCELLED' } })))
        await Registration.create({ eventId: ev._id, userId: m.userId, teamId: team._id, status: ev.fee > 0 ? 'PENDING_PAYMENT' : 'CONFIRMED', ...(ev.fee > 0 && { lockExpiresAt }) });
    }
  } catch (e) { await Team.updateOne({ _id: team._id }, { lockStatus: 'OPEN' }); await releaseSeat(ev._id); throw e; }
  if (ev.fee === 0) { await confirmTeam(claimed); return res.json({ confirmed: true }); }
  const mine = await Registration.findOne({ eventId: ev._id, userId: req.user._id, teamId: team._id });
  res.json({ registrationId: mine._id, lockExpiresAt, paymentMode: claimed.paymentMode, note: claimed.paymentMode === 'SPLIT_PAY' ? 'Share the invite so every member can pay their share' : undefined });
}
// GET /api/teams/my/:eventId – lets the Team Builder reopen with a live member count
export async function myTeam(req, res) {
  const team = await Team.findOne({ eventId: req.params.eventId, 'members.userId': req.user._id }).lean();
  res.json({ team, joinUrl: team && `${process.env.PUBLIC_BASE_URL}/join/${team.inviteCode}` });
}
// GET /api/teams/mine/:eventId – registrationId for a SPLIT_PAY member to pay
export async function myTeamReg(req, res) {
  const r = await Registration.findOne({ eventId: req.params.eventId, userId: req.user._id, status: { $ne: 'CANCELLED' } }).lean();
  res.json({ registration: r });
}
// Organizer-approved roster swap on a LOCKED team
export async function swapMember(req, res) {
  const { teamId, outUserId, inUserId } = z.object({ teamId: z.string(), outUserId: z.string(), inUserId: z.string() }).parse(req.body);
  const t = await Team.findById(teamId); if (!t) throw new HttpError(404, 'Team not found');
  const ev = await Event.findById(t.eventId);
  if (req.user.role !== 'ADMIN' && String(ev.organizerId) !== String(req.user._id)) throw new HttpError(403, 'Only the organizer can approve swaps');
  if (await inTeamAlready(t.eventId, inUserId)) throw new HttpError(409, 'Incoming student already in a team');
  await Team.updateOne({ _id: teamId }, { $pull: { members: { userId: outUserId } } });
  await Team.updateOne({ _id: teamId }, { $push: { members: { userId: inUserId, paid: true } } });
  await Registration.updateOne({ teamId, userId: outUserId }, { status: 'CANCELLED' });
  const reg = await Registration.create({ eventId: t.eventId, userId: inUserId, teamId, status: 'PENDING_PAYMENT' });
  const c = await confirmRegistration(reg._id); postConfirmEffects(c._id); res.json({ ok: true });
}
// GET /api/teams/pool/:eventId – opt-in "find a teammate" pool (solo, looking, not in a team)
export async function teammatePool(req, res) {
  const inTeam = (await Team.find({ eventId: req.params.eventId }).select('members.userId').lean()).flatMap(t => t.members.map(m => m.userId));
  const users = await User.find({ lookingForTeam: true, _id: { $nin: [...inTeam, req.user._id] } }).select('fullName branch semester skills githubUrl').limit(50).lean();
  res.json({ pool: users });
}
// PATCH /api/teams/:id/submission  – members only, after registration; frozen after event end
export async function submitProject(req, res) {
  const b = z.object({ github: z.string().url().optional(), demo: z.string().url().optional(), slides: z.string().url().optional() }).strict().parse(req.body);
  const t = await Team.findOne({ _id: req.params.id, 'members.userId': req.user._id, lockStatus: 'LOCKED' });
  if (!t) throw new HttpError(403, 'Submission unlocks after your team is confirmed');
  const ev = await Event.findById(t.eventId).lean(); if (ev.endTime < new Date()) throw new HttpError(409, 'Submissions closed');
  t.submissionLinks = { ...t.submissionLinks?.toObject?.(), ...b, submittedAt: new Date() }; await t.save(); res.json({ team: t });
}

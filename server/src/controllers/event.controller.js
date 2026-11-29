import { z } from 'zod';
import Event from '../models/Event.js';
import Registration from '../models/Registration.js';
import Payment from '../models/Payment.js';
import Announcement from '../models/Announcement.js';
import User from '../models/User.js';
import { HttpError } from '../utils/async.js';
import { enqueue } from '../utils/queue.js';
import { sendMail } from '../services/mail.service.js';
import { resyncEvent } from '../services/sheets.service.js';
import { issueAllForEvent } from '../services/certificate.service.js';

export const eventShape = z.object({
  upiId: z.string().regex(/^[\w.\-]{2,}@[A-Za-z][A-Za-z0-9.\-]+$/, 'Invalid UPI ID').optional(), upiName: z.string().max(50).optional(),
  title: z.string().min(3).max(120), description: z.string().max(4000).optional(), posterUrl: z.string().url().optional(), rulebookUrl: z.string().url().optional(),
  clubName: z.string().max(80).optional(), type: z.enum(['SOLO', 'TEAM', 'HACKATHON']), venue: z.string().min(2), startTime: z.coerce.date(), endTime: z.coerce.date(),
  capacity: z.number().int().min(1), fee: z.number().min(0).default(0), paymentModes: z.array(z.enum(['LEADER_PAY', 'SPLIT_PAY'])).default([]),
  minTeamSize: z.number().int().min(1).default(1), maxTeamSize: z.number().int().min(1).default(1),
  customQuestions: z.array(z.object({ key: z.string(), label: z.string(), type: z.enum(['text', 'boolean', 'select']).default('text'), options: z.array(z.string()).optional(), required: z.boolean().default(false) })).default([]),
  promoCodes: z.array(z.object({ code: z.string(), percentOff: z.number().max(100).optional(), flatOff: z.number().optional(), validTill: z.coerce.date().optional(), maxUses: z.number().optional() })).default([]),
  checkpoints: z.array(z.string()).default(['Main Gate']), googleSheetId: z.string().optional(), coordinator: z.object({ name: z.string(), phone: z.string().optional(), email: z.string().optional() }).optional(),
  hackathon: z.object({ prizePool: z.number().optional(), tracks: z.array(z.string()).default([]), problemStatements: z.array(z.object({ title: z.string(), body: z.string() })).default([]), rubric: z.array(z.object({ criterion: z.string(), weight: z.number() })).default([]), timeline: z.array(z.object({ label: z.string(), at: z.coerce.date() })).default([]) }).optional(),
});
export const eventBody = eventShape.refine(e => e.endTime > e.startTime, 'End must be after start').refine(e => e.type === 'SOLO' || e.maxTeamSize >= e.minTeamSize, 'maxTeamSize < minTeamSize');

// Public (authenticated) feed – only APPROVED
export async function listEvents(req, res) {
  const { type, free, open, q } = req.query;
  const f = { approvalStatus: 'APPROVED', endTime: { $gt: new Date() } };
  if (type) f.type = type; if (free === 'true') f.fee = 0; if (open === 'true') { f.availableSeats = { $gt: 0 }; f.registrationOpen = true; }
  if (q) f.title = new RegExp(String(q).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
  res.json({ events: await Event.find(f).select('-promoCodes -googleSheetId').sort({ startTime: 1 }).limit(100).lean() });
}
export async function getEvent(req, res) {
  const e = await Event.findById(req.params.id).select('-promoCodes').lean();
  if (!e || (e.approvalStatus !== 'APPROVED' && String(e.organizerId) !== String(req.user._id) && req.user.role !== 'ADMIN')) throw new HttpError(404, 'Not found');
  if (req.user.role === 'STUDENT') delete e.googleSheetId; res.json({ event: e });
}
export async function createEvent(req, res) {
  const b = eventBody.parse(req.body);
  const ev = await Event.create({ ...b, organizerId: req.user._id, availableSeats: b.capacity, approvalStatus: 'DRAFT' }); res.status(201).json({ event: ev });
}
export async function updateEvent(req, res) {
  const ev = await ownEvent(req); const b = eventShape.partial().parse(req.body);
  if ((b.endTime || ev.endTime) <= (b.startTime || ev.startTime)) throw new HttpError(400, 'End must be after start');
  if (ev.approvalStatus === 'APPROVED' && (b.venue || b.startTime || b.endTime || b.fee != null || b.upiId)) { ev.approvalStatus = 'PENDING_APPROVAL'; }       // material change => re-approval
  if (b.capacity != null) { const taken = ev.capacity - ev.availableSeats; if (b.capacity < taken) throw new HttpError(409, 'Capacity below current registrations'); ev.availableSeats = b.capacity - taken; }
  Object.assign(ev, b); await ev.save(); res.json({ event: ev });
}
export async function submitForApproval(req, res) {
  const ev = await ownEvent(req); if (!['DRAFT', 'REJECTED'].includes(ev.approvalStatus)) throw new HttpError(409, 'Already submitted');
  ev.approvalStatus = 'PENDING_APPROVAL'; ev.rejectionReason = undefined; await ev.save(); res.json({ event: ev });
}
async function ownEvent(req) {
  const ev = await Event.findById(req.params.id); if (!ev) throw new HttpError(404, 'Not found');
  if (req.user.role !== 'ADMIN' && String(ev.organizerId) !== String(req.user._id)) throw new HttpError(403, 'Not your event'); return ev;
}
// ----- Admin approval with clash detection -----
export async function clashes(ev) {
  return Event.find({ _id: { $ne: ev._id }, approvalStatus: 'APPROVED', venue: ev.venue, startTime: { $lt: ev.endTime }, endTime: { $gt: ev.startTime } }).select('title venue startTime endTime clubName').lean();
}
export async function pendingEvents(_req, res) {
  const evs = await Event.find({ approvalStatus: 'PENDING_APPROVAL' }).sort({ createdAt: 1 }).lean();
  const out = await Promise.all(evs.map(async e => ({ ...e, venueClashes: await clashes(e), timeOverlaps: await Event.find({ _id: { $ne: e._id }, approvalStatus: 'APPROVED', clubName: e.clubName, startTime: { $lt: e.endTime }, endTime: { $gt: e.startTime } }).select('title startTime endTime').lean() })));
  res.json({ events: out });
}
export async function decide(req, res) {
  const { decision, reason, overrideClash } = z.object({ decision: z.enum(['APPROVE', 'REJECT']), reason: z.string().max(300).optional(), overrideClash: z.boolean().optional() }).parse(req.body);
  const ev = await Event.findById(req.params.id); if (!ev || ev.approvalStatus !== 'PENDING_APPROVAL') throw new HttpError(409, 'Not pending');
  if (decision === 'APPROVE') { const c = await clashes(ev); if (c.length && !overrideClash) throw new HttpError(409, 'Venue/time clash', { code: 'CLASH', extra: { clashes: c } }); ev.approvalStatus = 'APPROVED'; }
  else { if (!reason) throw new HttpError(400, 'Give a reason'); ev.approvalStatus = 'REJECTED'; ev.rejectionReason = reason; }
  await ev.save(); res.json({ event: ev });
}
// ----- Organizer dashboard -----
export async function stats(req, res) {
  const ev = await ownEvent(req); const id = ev._id;
  const [byStatus, checked, rev, series] = await Promise.all([
    Registration.aggregate([{ $match: { eventId: id } }, { $group: { _id: '$status', n: { $sum: 1 } } }]),
    Registration.countDocuments({ eventId: id, status: 'CONFIRMED', 'checkpoints.0': { $exists: true } }),
    Payment.aggregate([{ $match: { eventId: id, status: 'CAPTURED' } }, { $group: { _id: null, paise: { $sum: '$amount' }, n: { $sum: 1 } } }]),
    Registration.aggregate([{ $match: { eventId: id, status: 'CONFIRMED' } }, { $group: { _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } }, n: { $sum: 1 } } }, { $sort: { _id: 1 } }]),
  ]);
  const c = Object.fromEntries(byStatus.map(x => [x._id, x.n])); const confirmed = c.CONFIRMED || 0;
  res.json({ counts: c, confirmed, checkedIn: checked, checkInPct: confirmed ? Math.round(checked * 100 / confirmed) : 0, revenueINR: (rev[0]?.paise || 0) / 100, payments: rev[0]?.n || 0, availableSeats: ev.availableSeats, capacity: ev.capacity, registrationOpen: ev.registrationOpen, perDay: series });
}
export async function killSwitch(req, res) {
  const ev = await ownEvent(req); ev.registrationOpen = z.object({ open: z.boolean() }).parse(req.body).open; await ev.save(); res.json({ registrationOpen: ev.registrationOpen });
}
export async function broadcast(req, res) {
  const ev = await ownEvent(req); const b = z.object({ message: z.string().min(3).max(600), urgent: z.boolean().default(false) }).parse(req.body);
  const a = await Announcement.create({ scope: 'EVENT', eventId: ev._id, message: b.message, urgent: b.urgent, createdBy: req.user._id });
  enqueue('broadcast-mail', async () => {
    const regs = await Registration.find({ eventId: ev._id, status: 'CONFIRMED' }).select('userId').lean();
    const users = await User.find({ _id: { $in: regs.map(r => r.userId) } }).select('email').lean();
    for (let i = 0; i < users.length; i += 40) await sendMail({ to: 'no-reply@campass.app', bcc: users.slice(i, i + 40).map(u => u.email).join(','), subject: `${b.urgent ? '🚨 ' : ''}${ev.title}`, html: `<p>${b.message.replace(/</g, '&lt;')}</p>` });
  });
  res.status(201).json({ announcement: a });
}
export async function resync(req, res) { const ev = await ownEvent(req); res.json(await resyncEvent(ev._id, { rebuild: req.query.rebuild === 'true' })); }
export async function exportCsv(req, res) {
  const ev = await ownEvent(req);
  const regs = await Registration.find({ eventId: ev._id, status: { $in: ['CONFIRMED', 'WAITLISTED'] } }).populate('userId', 'fullName usn branch semester email phoneNumber').populate('teamId', 'teamName').lean();
  const esc = v => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const rows = [['Reg ID', 'Name', 'USN', 'Branch', 'Sem', 'Email', 'Phone', 'Team', 'Status', 'Checked In', 'Check-in time']].concat(regs.map(r => [r._id, r.userId.fullName, r.userId.usn, r.userId.branch, r.userId.semester, r.userId.email, r.userId.phoneNumber, r.teamId?.teamName, r.status, r.checkpoints?.length ? 'YES' : 'NO', r.checkpoints?.[0]?.at?.toISOString?.() || '']));
  res.setHeader('Content-Type', 'text/csv'); res.setHeader('Content-Disposition', `attachment; filename="${ev.title.replace(/\W+/g, '_')}_attendance.csv"`);
  res.send('\ufeff' + rows.map(r => r.map(esc).join(',')).join('\n'));         // BOM => opens cleanly in Excel
}
export async function sendCertificates(req, res) { const ev = await ownEvent(req); if (ev.endTime > new Date()) throw new HttpError(409, 'Event has not ended'); res.json({ queued: await issueAllForEvent(ev._id) }); }
export async function rate(req, res) {
  const b = z.object({ rating: z.number().int().min(1).max(5), comment: z.string().max(300).optional() }).parse(req.body);
  const r = await Registration.findOneAndUpdate({ eventId: req.params.id, userId: req.user._id, status: 'CONFIRMED', 'feedback.rating': { $exists: false } }, { $set: { feedback: { ...b, at: new Date() } } });
  if (!r) throw new HttpError(409, 'Feedback not available'); res.json({ ok: true });
}
export async function bookmark(req, res) {
  const has = req.user.bookmarks.some(b => String(b) === req.params.id);
  await User.updateOne({ _id: req.user._id }, has ? { $pull: { bookmarks: req.params.id } } : { $addToSet: { bookmarks: req.params.id } }); res.json({ bookmarked: !has });
}

import { z } from 'zod';
import Event from '../models/Event.js';
import Registration from '../models/Registration.js';
import Payment from '../models/Payment.js';
import { HttpError } from '../utils/async.js';
import { enqueue } from '../utils/queue.js';
import { lockSeat, releaseSeat, confirmRegistration, postConfirmEffects, cancelRegistration, LOCK_MS, UNDO_MS, qrTokenFor } from '../services/registration.service.js';

const body = z.object({ eventId: z.string().length(24), customAnswers: z.record(z.any()).optional(), couponCode: z.string().max(30).optional() }).strict();

// POST /api/registrations/one-tap   body: { eventId, customAnswers?, couponCode? }  – identity comes from req.user ONLY
export async function oneTap(req, res) {
  const { eventId, customAnswers = {}, couponCode } = body.parse(req.body);
  const user = req.user;
  const event = await Event.findById(eventId).lean();
  if (!event || event.approvalStatus !== 'APPROVED') throw new HttpError(404, 'Event not available');
  if (event.type !== 'SOLO') throw new HttpError(400, 'Team events register through the Team Builder', { code: 'USE_TEAM_FLOW' });
  if (!event.registrationOpen) throw new HttpError(409, 'Registration is closed', { code: 'CLOSED' });

  // Smart diff #1: passport gaps (e.g. phone) -> frontend shows minimal modal, saves, then retries this same call
  const missing = [];
  if (!user.phoneNumber) missing.push('phoneNumber');
  if (user.isInternal && !user.usn) missing.push('usn');
  if (!user.isInternal && !user.collegeName) missing.push('collegeName');
  if (missing.length) throw new HttpError(422, 'Profile incomplete', { code: 'PROFILE_INCOMPLETE', missing, extra: { missing } });
  // Smart diff #2: only the event's own extra questions
  const missingAnswers = (event.customQuestions || []).filter(q => q.required && (customAnswers[q.key] === undefined || customAnswers[q.key] === '')).map(q => ({ key: q.key, label: q.label, type: q.type, options: q.options }));
  if (missingAnswers.length) throw new HttpError(422, 'More details needed', { code: 'QUESTIONS_REQUIRED', extra: { questions: missingAnswers } });

  const existing = await Registration.findOne({ eventId, userId: user._id, status: { $in: ['PENDING_PAYMENT', 'CONFIRMED', 'WAITLISTED'] } });
  if (existing) return res.json({ registration: existing, already: true });

  const seat = await lockSeat(eventId);                          // ATOMIC
  if (!seat) {
    const fresh = await Event.findById(eventId).lean();
    if (!fresh.registrationOpen) throw new HttpError(409, 'Registration is closed', { code: 'CLOSED' });
    const reg = await Registration.create({ eventId, userId: user._id, status: 'WAITLISTED', customAnswers });   // unique index guards dupes
    const position = await Registration.countDocuments({ eventId, status: 'WAITLISTED', createdAt: { $lte: reg.createdAt } });
    return res.status(202).json({ registration: reg, waitlistPosition: position });
  }
  let reg;
  try {
    const paid = event.fee > 0;
    reg = await Registration.create({
      eventId, userId: user._id, customAnswers,
      status: paid ? 'PENDING_PAYMENT' : 'CONFIRMED',
      ...(paid ? { lockExpiresAt: new Date(Date.now() + LOCK_MS) } : { finalizeAt: new Date(Date.now() + UNDO_MS) }),
    });
  } catch (e) { await releaseSeat(eventId); throw e; }          // duplicate/validation failure => give the seat back

  if (event.fee > 0) return res.status(201).json({ registration: reg, requiresPayment: true, lockExpiresAt: reg.lockExpiresAt, couponCode });
  await confirmRegistration(reg._id);                            // QR minted now; external side effects wait for undo window
  enqueue('finalize', async () => { await new Promise(r => setTimeout(r, UNDO_MS + 300)); await finalizeIfStillActive(reg._id); });
  res.status(201).json({ registration: await Registration.findById(reg._id), undoUntil: reg.finalizeAt });
}

async function finalizeIfStillActive(regId) {
  const r = await Registration.findOneAndUpdate({ _id: regId, status: 'CONFIRMED', finalizeAt: { $lte: new Date() } }, { $unset: { finalizeAt: 1 } }, { new: true });
  if (r) postConfirmEffects(r._id);                              // email + Sheets only after undo window closes
}
export { finalizeIfStillActive };

// POST /api/registrations/:id/undo – only inside the 5s window (free solo events)
export async function undo(req, res) {
  const reg = await Registration.findOne({ _id: req.params.id, userId: req.user._id, status: 'CONFIRMED', finalizeAt: { $gt: new Date() } });
  if (!reg) throw new HttpError(409, 'Too late to undo – use Cancel from My Passes');
  await cancelRegistration(reg._id); res.json({ ok: true });
}
// POST /api/registrations/:id/cancel
export async function cancel(req, res) {
  const reg = await Registration.findOne({ _id: req.params.id, userId: req.user._id });
  if (!reg) throw new HttpError(404, 'Not found');
  if (reg.teamId) throw new HttpError(409, 'Team registrations are cancelled by the organizer');
  if (await Payment.exists({ registrationId: reg._id, status: 'SUBMITTED' })) throw new HttpError(409, 'Your payment is being verified. Contact the organizer to cancel.');
  await cancelRegistration(reg._id); res.json({ ok: true });
}
// GET /api/registrations/mine  – wallet. The signed token is derived on demand (raw token is never stored)
export async function mine(req, res) {
  const regs = await Registration.find({ userId: req.user._id, status: { $ne: 'CANCELLED' } }).populate('eventId', 'title venue startTime endTime type checkpoints posterUrl').populate('teamId', 'teamName assignedTable lockStatus members leaderId paymentMode').sort({ createdAt: -1 }).lean();
  const User = (await import('../models/User.js')).default;
  const out = await Promise.all(regs.map(async r => {
    let roster;
    if (r.teamId) {
      const rs = await Registration.find({ teamId: r.teamId._id, status: { $ne: 'CANCELLED' } }).populate('userId', 'fullName usn').lean();
      roster = rs.map(x => ({ name: x.userId.fullName, usn: x.userId.usn, checkedIn: (x.checkpoints || []).length > 0, isMe: String(x.userId._id) === String(req.user._id) }));
    }
    const pay = await Payment.findOne({ registrationId: r._id }).sort({ createdAt: -1 }).select('status rejectReason').lean();
    return { ...r, paymentStatus: pay?.status, rejectReason: pay?.rejectReason, qrToken: r.status === 'CONFIRMED' ? qrTokenFor(r) : undefined, roster };
  }));
  res.json({ registrations: out });
}

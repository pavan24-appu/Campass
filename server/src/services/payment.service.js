import crypto from 'crypto';
import Event from '../models/Event.js';
import Payment from '../models/Payment.js';
import Registration from '../models/Registration.js';
import Team from '../models/Team.js';
import User from '../models/User.js';
import { env } from '../config/env.js';
import { confirmRegistration, postConfirmEffects, lockSeat, releaseSeat, REVIEW_MS } from './registration.service.js';
import { sendMail } from './mail.service.js';
import { enqueue } from '../utils/queue.js';
import { upiUri } from '../utils/upi.js';
import { HttpError } from '../utils/async.js';

// ---- Server-side pricing. Never trusts client amounts. Returns paise. ----
export function priceFor(event, { couponCode } = {}) {
  const base = event.fee;                                              // INR: per person (solo / split) or per team (leader pays)
  let discount = 0, applied;
  if (couponCode) {
    const c = (event.promoCodes || []).find(p => p.code?.toUpperCase() === couponCode.toUpperCase());
    if (!c || (c.validTill && c.validTill < new Date()) || (c.maxUses && c.used >= c.maxUses)) throw new HttpError(400, 'Invalid or expired promo code', { code: 'BAD_COUPON' });
    discount = c.percentOff ? Math.floor(base * c.percentOff / 100) : Math.min(base, c.flatOff || 0); applied = c.code;
  }
  return { amount: Math.round(Math.max(0, base - discount) * 100), discount: Math.round(discount * 100), couponCode: applied };
}

const checkoutView = (pay, event, reg) => {
  const payeeName = event.upiName || env.upi.name;
  // UPI apps block pay links to personal UPI IDs, so offer the button only for the configured merchant ID
  const merchantCode = env.upi.merchantCode && pay.upiId === env.upi.vpa ? env.upi.merchantCode : undefined;
  return {
    intent: !!merchantCode,
    paymentId: pay._id, status: pay.status, amount: pay.amount, upiId: pay.upiId, payeeName, name: event.title, ref: pay.ref,
    upiUri: upiUri({ vpa: pay.upiId, name: payeeName, paise: pay.amount, note: `${pay.ref} ${event.title}`, merchantCode, ref: pay.ref }),
    lockExpiresAt: reg.lockExpiresAt, rejectReason: pay.rejectReason,
  };
};

// Step 1: the student asks how to pay
export async function createOrderFor({ user, registrationId, couponCode }) {
  const reg = await Registration.findOne({ _id: registrationId, userId: user._id });
  if (!reg) throw new HttpError(404, 'Registration not found');
  const event = await Event.findById(reg.eventId).lean();
  let pay = await Payment.findOne({ registrationId: reg._id, status: { $in: ['CREATED', 'SUBMITTED', 'REJECTED'] } }).sort({ createdAt: -1 });
  if (pay?.status === 'SUBMITTED') return checkoutView(pay, event, reg);          // already waiting for verification
  if (reg.status !== 'PENDING_PAYMENT') throw new HttpError(409, 'Nothing to pay for (the hold may have expired)', { code: 'NO_PENDING' });
  if (reg.lockExpiresAt && reg.lockExpiresAt < new Date()) throw new HttpError(410, 'Seat hold expired', { code: 'LOCK_EXPIRED' });
  let team = null;
  if (reg.teamId) {
    team = await Team.findById(reg.teamId);
    if (team.members.length < event.minTeamSize) throw new HttpError(409, `Need at least ${event.minTeamSize} members`);
    if (team.paymentMode === 'LEADER_PAY' && String(team.leaderId) !== String(user._id)) throw new HttpError(403, 'Only the team leader pays for this team');
    if (team.paymentMode === 'SPLIT_PAY' && team.members.find(m => String(m.userId) === String(user._id))?.paid) throw new HttpError(409, 'You have already paid');
  }
  // Keep the earlier quote (and its promo code) if the student reopens the payment screen without a code
  const price = priceFor(event, { couponCode: couponCode || pay?.couponCode });
  if (price.amount === 0) { await applyPaid({ reg, team }); return { free: true }; }   // 100% promo
  const upiId = event.upiId || env.upi.vpa;
  if (!upiId) throw new HttpError(503, 'Payments are not set up yet. Ask the organizer to add a UPI ID.');
  if (!pay) pay = new Payment({ registrationId: reg._id, teamId: reg.teamId, eventId: event._id, userId: user._id, ref: `CP${crypto.randomBytes(5).toString('hex').toUpperCase()}`, upiId, amount: price.amount });
  if (pay.status === 'CREATED') Object.assign(pay, { upiId, amount: price.amount, discount: price.discount, couponCode: price.couponCode });
  try { await pay.save(); }
  catch (e) { if (e.code !== 11000) throw e; return createOrderFor({ user, registrationId, couponCode }); }   // a parallel request created it
  return checkoutView(pay, event, reg);
}

// Step 2: the student paid in their UPI app and types the UTR. This does NOT confirm the seat.
export async function submitUtr({ user, paymentId, utr }) {
  const pay = await Payment.findOne({ _id: paymentId, userId: user._id });
  if (!pay) throw new HttpError(404, 'Payment not found');
  if (!['CREATED', 'REJECTED'].includes(pay.status)) throw new HttpError(409, 'This payment was already submitted');
  try {
    const r = await Payment.updateOne({ _id: pay._id, status: pay.status }, { $set: { status: 'SUBMITTED', utr, submittedAt: new Date() }, $unset: { rejectReason: 1 } });
    if (!r.modifiedCount) throw new HttpError(409, 'This payment was already submitted');
  } catch (e) { if (e.code === 11000) throw new HttpError(409, 'This UTR has already been used', { code: 'UTR_USED' }); throw e; }
  // Hold the seat while the organizer checks. Teammates get a longer window to pay their share.
  await Registration.updateOne({ _id: pay.registrationId, status: 'PENDING_PAYMENT' }, { $unset: { lockExpiresAt: 1 } });
  if (pay.teamId) await Registration.updateMany({ teamId: pay.teamId, _id: { $ne: pay.registrationId }, status: 'PENDING_PAYMENT', lockExpiresAt: { $exists: true } }, { $set: { lockExpiresAt: new Date(Date.now() + REVIEW_MS) } });
  return { ok: true, status: 'SUBMITTED' };
}

// Step 3: the organizer finds the UTR in the bank / UPI statement and approves. Atomic status gate: safe against double taps.
export async function approvePayment({ paymentId, reviewer }) {
  const pay = await Payment.findOneAndUpdate({ _id: paymentId, status: 'SUBMITTED' }, { $set: { status: 'CAPTURED', processedAt: new Date(), reviewedBy: reviewer._id } }, { new: true });
  if (!pay) throw new HttpError(409, 'Already reviewed');
  const undo = async (message) => { await Payment.updateOne({ _id: pay._id }, { $set: { status: 'SUBMITTED' }, $unset: { processedAt: 1, reviewedBy: 1 } }); throw new HttpError(409, message); };
  const reg = await Registration.findById(pay.registrationId);
  const team = pay.teamId ? await Team.findById(pay.teamId) : null;
  if (!reg || reg.status === 'CANCELLED') {
    if (!reg || team) await undo('This registration was cancelled. Refund the money yourself, then reject.');
    if (!(await lockSeat(reg.eventId))) await undo('No seat is available. Refund the money yourself, then reject.');
    try { reg.status = 'PENDING_PAYMENT'; await reg.save(); }
    catch { await releaseSeat(reg.eventId); await undo('The student has another registration for this event. Refund, then reject.'); }
  }
  await applyPaid({ reg, team });
  if (pay.couponCode) await Event.updateOne({ _id: pay.eventId, 'promoCodes.code': pay.couponCode }, { $inc: { 'promoCodes.$.used': 1 } });
  return { ok: true };
}

export async function rejectPayment({ paymentId, reviewer, reason }) {
  const pay = await Payment.findOneAndUpdate({ _id: paymentId, status: 'SUBMITTED' }, { $set: { status: 'REJECTED', rejectReason: reason, processedAt: new Date(), reviewedBy: reviewer._id } }, { new: true });
  if (!pay) throw new HttpError(409, 'Already reviewed');
  // Give the student time to correct the UTR before the seat is released
  await Registration.updateOne({ _id: pay.registrationId, status: 'PENDING_PAYMENT' }, { $set: { lockExpiresAt: new Date(Date.now() + REVIEW_MS) } });
  enqueue('payment-rejected', async () => {
    const [u, ev] = await Promise.all([User.findById(pay.userId).lean(), Event.findById(pay.eventId).lean()]);
    await sendMail({ to: u.email, subject: `Payment not verified: ${ev.title}`, html: `<p>${reason.replace(/</g, '&lt;')}</p><p>Open Campass → My Passes within 24 hours to correct it.</p>` });
  });
  return { ok: true };
}

async function applyPaid({ reg, team }) {
  if (!team) { const r = await confirmRegistration(reg._id); if (r) postConfirmEffects(r._id); return; }
  if (team.paymentMode === 'LEADER_PAY') return confirmTeam(team);                         // one payment => everyone confirmed
  await Team.updateOne({ _id: team._id, 'members.userId': reg.userId }, { $set: { 'members.$.paid': true } });
  await Registration.updateOne({ _id: reg._id }, { $unset: { lockExpiresAt: 1 } });
  const fresh = await Team.findById(team._id);
  if (fresh.members.every(m => m.paid)) await confirmTeam(fresh);                          // last SPLIT_PAY member flips the team
}
export async function confirmTeam(team) {
  const t = await Team.findOneAndUpdate({ _id: team._id, lockStatus: { $ne: 'LOCKED' } }, { $set: { lockStatus: 'LOCKED' } }, { new: true });
  if (!t) return;                                                                          // already confirmed (idempotent)
  const regs = await Registration.find({ teamId: t._id, status: { $in: ['PENDING_PAYMENT', 'CONFIRMED'] } });
  for (const r of regs) { const c = await confirmRegistration(r._id); if (c) postConfirmEffects(c._id); }   // individual QR per member
}

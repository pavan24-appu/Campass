import mongoose from 'mongoose';
import Event from '../models/Event.js';
import Registration from '../models/Registration.js';
import Team from '../models/Team.js';
import User from '../models/User.js';
import { signQr, sha256 } from '../utils/crypto.js';
import { enqueue } from '../utils/queue.js';
import { sendPassEmail } from './pass.service.js';
import { sendWhatsAppPass } from './whatsapp.service.js';
import { appendRegistrationRows } from './sheets.service.js';

export const LOCK_MS = 15 * 60 * 1000;                 // time to pay and enter the UTR
export const REVIEW_MS = 24 * 60 * 60 * 1000;           // waitlist promotions, corrections, teammates
export const UNDO_MS = 5 * 1000;

// ---- Atomic seat lock: single conditional update, no check-then-save ----
export const lockSeat = (eventId) => Event.findOneAndUpdate(
  { _id: eventId, approvalStatus: 'APPROVED', registrationOpen: true, availableSeats: { $gt: 0 }, endTime: { $gt: new Date() } },
  { $inc: { availableSeats: -1 } }, { new: true });
export const releaseSeat = (eventId, n = 1) => Event.updateOne({ _id: eventId, $expr: { $lt: [{ $add: ['$availableSeats', n - 1] }, '$capacity'] } }, { $inc: { availableSeats: n } });

// ---- Confirm: flips to CONFIRMED, mints signed QR, then fires slow work in background ----
export async function confirmRegistration(regId) {
  const reg = await Registration.findOneAndUpdate(
    { _id: regId, status: { $in: ['PENDING_PAYMENT', 'CONFIRMED'] } },
    { $set: { status: 'CONFIRMED' }, $unset: { lockExpiresAt: 1 } }, { new: true });
  if (!reg) return null;
  if (!reg.qrTokenHash) {
    const token = signQr({ regId: reg._id, eventId: reg.eventId, userId: reg.userId, teamId: reg.teamId });
    reg.qrTokenHash = sha256(token); await reg.save();
  }
  return reg;
}
// Fire-and-forget side effects (email PDF pass + sheet row). Never awaited by request handlers.
export function postConfirmEffects(regId) {
  enqueue('pass-email', () => sendPassEmail(regId));
  enqueue('pass-whatsapp', () => sendWhatsAppPass(regId));
  enqueue('sheet-append', () => appendRegistrationRows(regId));
}
export const qrTokenFor = (reg) => signQr({ regId: reg._id, eventId: reg.eventId, userId: reg.userId, teamId: reg.teamId });

// ---- Cancel + free the seat + promote next on waitlist ----
export async function cancelRegistration(regId, { releases = true } = {}) {
  const reg = await Registration.findOneAndUpdate({ _id: regId, status: { $in: ['PENDING_PAYMENT', 'CONFIRMED', 'WAITLISTED'] } }, { $set: { status: 'CANCELLED' }, $unset: { lockExpiresAt: 1, finalizeAt: 1 } }, { new: false });
  if (!reg) return null;
  const heldSeat = reg.status !== 'WAITLISTED';
  const ev = await Event.findById(reg.eventId).lean();
  if (heldSeat && releases && ev?.type === 'SOLO') { await releaseSeat(reg.eventId); await promoteWaitlist(reg.eventId); }
  return reg;
}

// ---- Waitlist: when a seat frees, atomically take it for the oldest waitlisted student ----
export async function promoteWaitlist(eventId) {
  for (;;) {
    const next = await Registration.findOne({ eventId, status: 'WAITLISTED' }).sort({ createdAt: 1 });
    if (!next) return;
    const ev = await lockSeat(eventId);
    if (!ev) return;                                       // no seat after all
    const paid = ev.fee > 0;
    const claimed = await Registration.findOneAndUpdate({ _id: next._id, status: 'WAITLISTED' },
      paid ? { $set: { status: 'PENDING_PAYMENT', lockExpiresAt: new Date(Date.now() + REVIEW_MS) } } : { $set: { status: 'CONFIRMED' } }, { new: true });
    if (!claimed) { await releaseSeat(eventId); continue; }   // someone else promoted/cancelled them
    const user = await User.findById(claimed.userId).lean();
    enqueue('waitlist-notify', async () => {
      const { sendMail } = await import('./mail.service.js');
      await sendMail({ to: user.email, subject: `A seat opened up: ${ev.title}`, html: paid ? `<p>Complete payment in Campass → My Passes within 24 hours.</p>` : `<p>You're in! Open Campass → My Passes.</p>` });
    });
    if (!paid) { await confirmRegistration(claimed._id); postConfirmEffects(claimed._id); }
    return claimed;
  }
}

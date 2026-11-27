import cron from 'node-cron';
import Registration from '../models/Registration.js';
import Team from '../models/Team.js';
import Payment from '../models/Payment.js';
import { releaseSeat, promoteWaitlist, cancelRegistration } from '../services/registration.service.js';
import { finalizeIfStillActive } from '../controllers/registration.controller.js';

// Runs every 30s. Idempotent: each cancel is an atomic status transition, so overlapping runs never double-release a seat.
export async function sweepExpiredLocks() {
  const now = new Date();
  // 1) Team checkouts: release ONE slot per expired team, reopen roster
  const teamIds = await Registration.distinct('teamId', { status: 'PENDING_PAYMENT', lockExpiresAt: { $lt: now }, teamId: { $ne: null } });
  for (const teamId of teamIds) {
    if (await Payment.exists({ teamId, status: 'SUBMITTED' })) continue;   // a payment is waiting for verification
    const t = await Team.findOneAndUpdate({ _id: teamId, lockStatus: 'CHECKOUT' }, { $set: { lockStatus: 'OPEN' } }, { new: false });
    if (!t) continue;
    await Team.updateOne({ _id: teamId }, { $set: { 'members.$[].paid': false } });
    await Registration.updateMany({ teamId, status: 'PENDING_PAYMENT' }, { $set: { status: 'CANCELLED' }, $unset: { lockExpiresAt: 1 } });
    await releaseSeat(t.eventId); await promoteTeamWaitlist?.(t.eventId);
  }
  // 2) Solo paid holds
  const expired = await Registration.find({ status: 'PENDING_PAYMENT', lockExpiresAt: { $lt: now }, teamId: null }).select('_id').limit(200).lean();
  for (const r of expired) await cancelRegistration(r._id);     // releases seat + promotes next waitlisted student + notifies them
  // 3) Free-registration undo windows that closed while the process slept
  const due = await Registration.find({ status: 'CONFIRMED', finalizeAt: { $lte: now } }).select('_id').limit(200).lean();
  for (const r of due) await finalizeIfStillActive(r._id);
}
const promoteTeamWaitlist = undefined;   // team waitlists are not auto-promoted in v1
export const startJobs = () => cron.schedule('*/30 * * * * *', () => sweepExpiredLocks().catch(e => console.error('[expiry]', e)));

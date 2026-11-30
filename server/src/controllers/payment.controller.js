import { z } from 'zod';
import Payment from '../models/Payment.js';
import Event from '../models/Event.js';
import Team from '../models/Team.js';
import { env } from '../config/env.js';
import { HttpError } from '../utils/async.js';
import { createOrderFor, submitUtr, approvePayment, rejectPayment } from '../services/payment.service.js';
import { looksFake } from '../utils/utr.js';
import { receiptPdf } from '../services/receipt.service.js';

const id = z.string().regex(/^[a-f0-9]{24}$/i);
// POST /api/payments/order { registrationId, couponCode? }
export async function createOrder(req, res) {
  const b = z.object({ registrationId: id, couponCode: z.string().max(30).optional() }).strict().parse(req.body);
  res.json(await createOrderFor({ user: req.user, ...b }));
}
// POST /api/payments/:id/utr { utr }
export async function utr(req, res) {
  const b = z.object({ utr: z.string().trim().regex(/^\d{12}$/, 'UTR must be 12 digits').refine(v => !looksFake(v), 'That does not look like a real UTR. Copy the 12-digit number from the payment in your UPI app.') }).strict().parse(req.body);
  res.json(await submitUtr({ user: req.user, paymentId: id.parse(req.params.id), utr: b.utr }));
}
// GET /api/organizer/payments – payments waiting for verification (organizer: own events, admin: all)
export async function reviewQueue(req, res) {
  const f = { status: 'SUBMITTED' };
  if (req.user.role !== 'ADMIN') f.eventId = { $in: await Event.find({ organizerId: req.user._id }).distinct('_id') };
  const payments = await Payment.find(f).sort({ submittedAt: 1 }).limit(200)
    .populate('userId', 'fullName usn email phoneNumber').populate('eventId', 'title').populate('registrationId', 'status').lean();
  res.json({ payments });
}
// POST /api/organizer/payments/:id/decision { decision, reason? }
export async function review(req, res) {
  const b = z.object({ decision: z.enum(['APPROVE', 'REJECT']), reason: z.string().max(300).optional() }).strict().parse(req.body);
  const pay = await Payment.findById(id.parse(req.params.id)); if (!pay) throw new HttpError(404, 'Payment not found');
  const ev = await Event.findById(pay.eventId).lean();
  if (req.user.role !== 'ADMIN' && String(ev.organizerId) !== String(req.user._id)) throw new HttpError(403, 'Not your event');
  if (b.decision === 'APPROVE') return res.json(await approvePayment({ paymentId: pay._id, reviewer: req.user }));
  if (!b.reason) throw new HttpError(400, 'Give a reason');
  res.json(await rejectPayment({ paymentId: pay._id, reviewer: req.user, reason: b.reason }));
}
// GET /api/payments/mine – my own payments, plus the payment status of teams I lead
export async function myPayments(req, res) {
  const found = await Payment.find({ userId: req.user._id, status: { $ne: 'CREATED' } })
    .populate('eventId', 'title venue startTime').populate('teamId', 'teamName paymentMode').populate('registrationId', 'status').sort({ createdAt: -1 }).lean();
  const payments = found.map(({ reviewedBy, ...p }) => p);

  const led = await Team.find({ leaderId: req.user._id }).populate('eventId', 'title fee').populate('members.userId', 'fullName usn').sort({ createdAt: -1 }).lean();
  const paidTeams = led.filter(t => t.eventId && t.eventId.fee > 0);
  const teamPays = await Payment.find({ teamId: { $in: paidTeams.map(t => t._id) }, status: { $ne: 'CREATED' } }).sort({ createdAt: 1 }).select('teamId userId status amount processedAt').lean();
  const teams = paidTeams.map(t => {
    const mine = teamPays.filter(p => String(p.teamId) === String(t._id));
    const latest = (userId) => mine.filter(p => String(p.userId) === String(userId)).pop();       // oldest first, so pop = newest
    const split = t.paymentMode === 'SPLIT_PAY';
    // teammates see only status and amount here, never each other's UTR
    const members = t.members.filter(m => m.userId).map(m => {
      const p = latest(split ? m.userId._id : t.leaderId);
      return { name: m.userId.fullName, usn: m.userId.usn, isLeader: String(m.userId._id) === String(t.leaderId), status: p?.status || 'NOT_PAID', ...(split && p && { amount: p.amount }) };
    });
    return { _id: t._id, teamName: t.teamName, event: t.eventId.title, paymentMode: t.paymentMode, members };
  });
  res.json({ payments, teams });
}
// GET /api/payments/:id/receipt  – PDF, only for verified payments
export async function receipt(req, res) {
  const pay = await Payment.findOne({ _id: id.parse(req.params.id), userId: req.user._id, status: { $in: ['CAPTURED', 'REFUNDED'] } });
  if (!pay) throw new HttpError(404, 'Receipt not found');
  if (!pay.receiptNo) { pay.receiptNo = `CP-${new Date().getFullYear()}-${pay._id.toString().slice(-6).toUpperCase()}`; pay.receiptUrl = `${env.baseUrl}/payments`; await pay.save(); }
  const event = await Event.findById(pay.eventId).lean();
  res.setHeader('Content-Type', 'application/pdf'); res.setHeader('Content-Disposition', `attachment; filename="${pay.receiptNo}.pdf"`);
  receiptPdf({ payment: pay, event, user: req.user }).pipe(res);
}

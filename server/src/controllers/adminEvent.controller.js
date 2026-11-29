// Admin-only event management used by the website's Admin Panel
import { z } from 'zod';
import Event from '../models/Event.js';
import Registration from '../models/Registration.js';
import Team from '../models/Team.js';
import Announcement from '../models/Announcement.js';
import { HttpError } from '../utils/async.js';
import { env } from '../config/env.js';
import { eventBody, clashes } from './event.controller.js';

const OPTIONAL = ['description', 'posterUrl', 'rulebookUrl', 'clubName', 'upiId', 'upiName', 'googleSheetId', 'coordinator'];

// Rules that the website form relies on
function check(b) {
  if (b.type !== 'SOLO' && b.fee > 0 && !b.paymentModes.length) throw new HttpError(400, 'Choose who pays for a paid team event');
  if (b.fee > 0 && !b.upiId && !env.upi.vpa) throw new HttpError(400, 'Enter a UPI ID, or set UPI_ID on the server');
}
async function assertNoClash(ev, override) {
  if (override) return;
  const c = await clashes(ev);
  if (c.length) throw new HttpError(409, `Venue already booked by: ${c.map(x => x.title).join(', ')}`, { code: 'CLASH' });
}
const flags = z.object({ publish: z.boolean().optional(), overrideClash: z.boolean().optional() });

export async function listAll(_req, res) {
  const [events, counts] = await Promise.all([
    Event.find().sort({ startTime: -1 }).limit(300).lean(),
    Registration.aggregate([{ $match: { status: { $in: ['CONFIRMED', 'PENDING_PAYMENT', 'WAITLISTED'] } } }, { $group: { _id: '$eventId', n: { $sum: 1 } } }]),
  ]);
  const n = new Map(counts.map(c => [String(c._id), c.n]));
  res.json({ events: events.map(e => ({ ...e, registrations: n.get(String(e._id)) || 0 })) });
}

export async function create(req, res) {
  const b = eventBody.parse(req.body); const f = flags.parse(req.body); check(b);
  if (b.type === 'SOLO') Object.assign(b, { minTeamSize: 1, maxTeamSize: 1, paymentModes: [] });
  const ev = new Event({ ...b, organizerId: req.user._id, availableSeats: b.capacity, approvalStatus: f.publish ? 'APPROVED' : 'DRAFT' });
  if (f.publish) await assertNoClash(ev, f.overrideClash);
  await ev.save(); res.status(201).json({ event: ev });
}

export async function update(req, res) {
  const ev = await find(req); const b = eventBody.parse(req.body); const f = flags.parse(req.body); check(b);
  if (b.type === 'SOLO') Object.assign(b, { minTeamSize: 1, maxTeamSize: 1, paymentModes: [] });
  if (b.type !== ev.type && await inUse(ev._id)) throw new HttpError(409, 'The type cannot change after students have registered');

  // keep how many times each coupon was already used
  const used = new Map((ev.promoCodes || []).map(p => [p.code?.toUpperCase(), p.used || 0]));
  // change only what the form sent, so other settings are not reset
  const changes = {};
  for (const k of Object.keys(b)) if (k in req.body && k !== 'capacity') changes[k] = b[k];
  for (const k of OPTIONAL) if (!(k in req.body)) changes[k] = undefined;           // emptied in the form
  if (changes.promoCodes) changes.promoCodes = changes.promoCodes.map(p => ({ ...p, used: used.get(p.code.toUpperCase()) || 0 }));
  if (changes.hackathon) {
    const sent = Object.fromEntries(Object.entries(changes.hackathon).filter(([k]) => k in req.body.hackathon));
    if (!('prizePool' in sent)) sent.prizePool = undefined;
    changes.hackathon = { ...(ev.toObject().hackathon || {}), ...sent };
  }
  Object.assign(ev, changes);
  if (f.publish) ev.approvalStatus = 'APPROVED';
  if (ev.approvalStatus === 'APPROVED') await assertNoClash(ev, f.overrideClash);
  await ev.validate();

  // seats change atomically so a registration happening right now is not lost
  const delta = b.capacity - ev.capacity;
  if (delta !== 0) {
    const ok = await Event.findOneAndUpdate({ _id: ev._id, capacity: ev.capacity, availableSeats: { $gte: -delta } }, { $inc: { capacity: delta, availableSeats: delta } }, { new: true });
    if (!ok) throw new HttpError(409, 'Capacity is below current registrations');
    await ev.save();
    return res.json({ event: await Event.findById(ev._id) });
  }
  await ev.save(); res.json({ event: ev });
}

export async function publish(req, res) {
  const f = z.object({ publish: z.boolean(), overrideClash: z.boolean().optional() }).parse(req.body);
  const ev = await find(req);
  if (f.publish) await assertNoClash(ev, f.overrideClash);
  ev.approvalStatus = f.publish ? 'APPROVED' : 'DRAFT'; ev.rejectionReason = undefined;
  await ev.save(); res.json({ event: ev });
}

export async function remove(req, res) {
  const ev = await find(req);
  if (await inUse(ev._id)) throw new HttpError(409, 'Students have registered for this event, so it cannot be deleted. Hide it instead.');
  await Promise.all([Announcement.deleteMany({ eventId: ev._id }), ev.deleteOne()]);
  res.json({ ok: true });
}

// any registration or team, including cancelled ones, keeps payment history attached to the event
const inUse = async (eventId) => Boolean(await Registration.exists({ eventId }) || await Team.exists({ eventId }));
async function find(req) { const ev = await Event.findById(req.params.id); if (!ev) throw new HttpError(404, 'Event not found'); return ev; }

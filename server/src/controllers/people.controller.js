// Participant lists (admin + volunteer), the account list (admin) and shareable pass links
import QRCode from 'qrcode';
import Event from '../models/Event.js';
import Registration from '../models/Registration.js';
import Team from '../models/Team.js';
import User from '../models/User.js';
import { HttpError } from '../utils/async.js';
import { signPassLink, readPassLink } from '../utils/passLink.js';
import { qrTokenFor } from '../services/registration.service.js';
import { sendWhatsAppPass, whatsappReady, eventDate } from '../services/whatsapp.service.js';

const ACTIVE = ['CONFIRMED', 'PENDING_PAYMENT', 'WAITLISTED'];
const isId = (v) => /^[a-f0-9]{24}$/i.test(v);
const serverUrl = (req) => `${req.protocol}://${req.get('host')}`;

// GET /api/staff/events
export async function staffEvents(req, res) {
  const f = req.user.role === 'ADMIN' ? {} : { approvalStatus: 'APPROVED' };     // volunteers do not see drafts
  const [events, counts] = await Promise.all([
    Event.find(f).select('title venue startTime endTime type').sort({ startTime: -1 }).limit(300).lean(),
    Registration.aggregate([{ $match: { status: { $in: ACTIVE } } }, { $group: { _id: { e: '$eventId', s: '$status' }, n: { $sum: 1 } } }]),
  ]);
  res.json({ events: events.map(e => ({ ...e, counts: Object.fromEntries(counts.filter(c => String(c._id.e) === String(e._id)).map(c => [c._id.s, c.n])) })) });
}

// GET /api/staff/events/:id/participants
export async function participants(req, res) {
  if (!isId(req.params.id)) throw new HttpError(404, 'Event not found');
  const admin = req.user.role === 'ADMIN';
  const event = await Event.findById(req.params.id).lean();
  if (!event || (!admin && event.approvalStatus !== 'APPROVED')) throw new HttpError(404, 'Event not found');
  const regs = await Registration.find({ eventId: event._id, status: { $in: ACTIVE } }).sort({ createdAt: 1 })
    .populate('userId', 'fullName usn phoneNumber collegeName branch semester whatsappOptIn').populate('teamId', 'teamName').lean();
  const rows = regs.filter(r => r.userId).map(r => {
    const u = r.userId;
    const row = {
      _id: r._id, name: u.fullName, usn: u.usn, phone: u.phoneNumber, college: u.collegeName, branch: u.branch, semester: u.semester,
      team: r.teamId?.teamName, status: r.status, checkedIn: (r.checkpoints || []).length > 0, registeredAt: r.createdAt,
    };
    if (!admin) return row;
    row.whatsapp = { optIn: !!u.whatsappOptIn, status: r.whatsapp?.status, at: r.whatsapp?.at, error: r.whatsapp?.error };
    // a ready-made chat link, for sending from the admin's own WhatsApp
    if (r.status === 'CONFIRMED' && u.phoneNumber && new Date(event.endTime) > new Date()) {
      const link = `${serverUrl(req)}/api/public/pass/${signPassLink(r._id, event.endTime)}`;
      const text = `Hi ${u.fullName}, you are invited! Your registration for ${event.title} is confirmed.\nDate: ${eventDate(event.startTime)}\nVenue: ${event.venue}\nYour QR entry pass (do not share it): ${link}`;
      row.waUrl = `https://wa.me/91${u.phoneNumber}?text=${encodeURIComponent(text)}`;
    }
    return row;
  });
  res.json({ event: { _id: event._id, title: event.title, venue: event.venue, startTime: event.startTime }, participants: rows, ...(admin && { autoWhatsApp: whatsappReady() }) });
}

// GET /api/organizer/events/:id/participants – organizers see their own events, admins any
export async function organizerParticipants(req, res) {
  if (!isId(req.params.id)) throw new HttpError(404, 'Event not found');
  const event = await Event.findById(req.params.id).lean();
  if (!event) throw new HttpError(404, 'Event not found');
  if (req.user.role !== 'ADMIN' && String(event.organizerId) !== String(req.user._id)) throw new HttpError(403, 'Not your event');
  const regs = await Registration.find({ eventId: event._id, status: { $in: ACTIVE } }).sort({ createdAt: 1 })
    .populate('userId', 'fullName usn phoneNumber collegeName branch semester').populate('teamId', 'teamName').lean();
  res.json({ event: { _id: event._id, title: event.title }, participants: regs.filter(r => r.userId).map(r => ({
    _id: r._id, name: r.userId.fullName, usn: r.userId.usn, phone: r.userId.phoneNumber, college: r.userId.collegeName, branch: r.userId.branch,
    semester: r.userId.semester, team: r.teamId?.teamName, status: r.status, checkedIn: (r.checkpoints || []).length > 0, registeredAt: r.createdAt })) });
}

// GET /api/admin/users – everyone who has created an account or signed in
export async function allUsers(_req, res) {
  const [users, counts] = await Promise.all([
    User.find().select('fullName email usn phoneNumber collegeName branch semester role isInternal createdAt lastLoginAt').sort({ createdAt: -1 }).lean(),
    Registration.aggregate([{ $match: { status: { $in: ACTIVE } } }, { $group: { _id: '$userId', n: { $sum: 1 } } }]),
  ]);
  const n = new Map(counts.map(c => [String(c._id), c.n]));
  res.json({ users: users.map(u => ({ ...u, registrations: n.get(String(u._id)) || 0 })) });
}

// POST /api/admin/registrations/:id/whatsapp
export async function sendPass(req, res) {
  if (!isId(req.params.id)) throw new HttpError(404, 'Registration not found');
  const r = await sendWhatsAppPass(req.params.id, { force: true });
  if (!r.sent) throw new HttpError(409, r.reason);
  res.json(r);
}

// ---- Public pass page: the signed link is the permission ----
async function fromLink(token) {
  let id; try { id = readPassLink(token); } catch { throw new HttpError(404, 'This pass link is invalid or has expired'); }
  const reg = await Registration.findById(id).lean();
  if (!reg || reg.status !== 'CONFIRMED') throw new HttpError(404, 'This pass is no longer valid');
  return reg;
}
export async function passImage(req, res) {
  const reg = await fromLink(req.params.token);
  const png = await QRCode.toBuffer(qrTokenFor(reg), { errorCorrectionLevel: 'M', width: 600, margin: 3 });
  res.set({ 'Content-Type': 'image/png', 'Cache-Control': 'private, no-store' }).send(png);
}
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export async function passPage(req, res) {
  const reg = await fromLink(req.params.token);
  const [ev, u] = await Promise.all([Event.findById(reg.eventId).lean(), User.findById(reg.userId).lean()]);
  const team = reg.teamId ? await Team.findById(reg.teamId).lean() : null;
  res.set({ 'Cache-Control': 'private, no-store', 'X-Robots-Tag': 'noindex' }).type('html').send(`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Your event pass</title></head>
<body style="font-family:system-ui,sans-serif;text-align:center;padding:24px;background:#fff;color:#111">
<h2>${esc(ev.title)}</h2><p>${esc(eventDate(ev.startTime))}<br>${esc(ev.venue)}</p>
<img src="${esc(req.baseUrl)}/public/pass/${esc(req.params.token)}/qr.png" alt="Entry QR code" style="width:min(300px,90vw)">
<h3>${esc(u.fullName)}</h3><p>${esc(u.usn || '')}${team ? ' · Team ' + esc(team.teamName) : ''}</p><p style="color:#666;font-size:13px">Show this QR at the entry gate. It works once at each checkpoint.</p></body></html>`);
}

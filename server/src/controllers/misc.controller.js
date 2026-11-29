import { z } from 'zod';
import Announcement from '../models/Announcement.js';
import Registration from '../models/Registration.js';
import User from '../models/User.js';
import { HttpError } from '../utils/async.js';
import { scanPass, checkpointLog } from '../services/scan.service.js';
import { renderCertificateFor } from '../services/certificate.service.js';
import Event from '../models/Event.js';

export async function feed(req, res) {
  const mine = await Registration.find({ userId: req.user._id, status: 'CONFIRMED' }).distinct('eventId');
  const a = await Announcement.find({ hidden: { $ne: true }, $or: [{ scope: 'GLOBAL' }, { scope: 'EVENT', eventId: { $in: mine } }] }).sort({ createdAt: -1 }).limit(50).lean(); res.json({ announcements: a });
}
export async function globalAnnounce(req, res) {
  const b = z.object({ message: z.string().min(3).max(600), urgent: z.boolean().default(false) }).parse(req.body);
  res.status(201).json({ announcement: await Announcement.create({ scope: 'GLOBAL', ...b, createdBy: req.user._id }) });
}
// ---- Scanner (VOLUNTEER / ORGANIZER / ADMIN) ----
export async function scan(req, res) {
  const b = z.object({ token: z.string().min(20), checkpoint: z.string().min(1), eventId: z.string().optional() }).parse(req.body);
  res.json(await scanPass({ ...b, volunteer: req.user }));
}
export async function scannerEvents(req, res) {   // minimal fields only: no fees, no sheet ids
  const now = new Date(); const day = 864e5;
  const f = { approvalStatus: 'APPROVED', startTime: { $lt: new Date(+now + day) }, endTime: { $gt: new Date(+now - day) } };
  if (req.user.role === 'ORGANIZER') f.organizerId = req.user._id;
  res.json({ events: await Event.find(f).select('title venue checkpoints startTime').lean() });
}
export async function logs(req, res) { res.json({ logs: await checkpointLog(req.params.eventId) }); }
// ---- Role management (ADMIN) ----
export async function setRole(req, res) {
  const b = z.object({ email: z.string().email(), role: z.enum(['STUDENT', 'ORGANIZER', 'VOLUNTEER', 'ADMIN']), clubId: z.string().optional() }).parse(req.body);
  const u = await User.findOneAndUpdate({ email: b.email.toLowerCase() }, { role: b.role, clubId: b.clubId }, { new: true }); if (!u) throw new HttpError(404, 'User has not signed in yet');
  res.json({ user: { email: u.email, role: u.role } });
}
// ---- Certificates ----
export async function myCertificates(req, res) {
  res.json({ certificates: await Registration.find({ userId: req.user._id, certificateId: { $exists: true } }).populate('eventId', 'title startTime').select('certificateId certificateUrl eventId').lean() });
}
export async function certificatePdf(req, res) {
  const r = await Registration.findOne({ _id: req.params.regId, userId: req.user._id, certificateId: { $exists: true } }); if (!r) throw new HttpError(404, 'Not found');
  res.setHeader('Content-Type', 'application/pdf'); res.send(await renderCertificateFor(r._id));
}
// PUBLIC verification (no auth, reveals only name/event/date – never contact details)
export async function verifyCertificate(req, res) {
  const r = await Registration.findOne({ certificateId: req.params.id }).populate('userId', 'fullName usn').populate('eventId', 'title startTime venue').lean();
  if (!r) return res.status(404).json({ valid: false });
  res.json({ valid: true, name: r.userId.fullName, usn: r.userId.usn, event: r.eventId.title, date: r.eventId.startTime, checkedInAt: r.checkpoints?.[0]?.at });
}

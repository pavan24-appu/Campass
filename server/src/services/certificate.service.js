import PDFDocument from 'pdfkit';
import QRCode from 'qrcode';
import crypto from 'crypto';
import Registration from '../models/Registration.js';
import Event from '../models/Event.js';
import User from '../models/User.js';
import { sendMail } from './mail.service.js';
import { enqueue } from '../utils/queue.js';
import { env } from '../config/env.js';

export const verifyUrl = (id) => `${env.baseUrl}/verify/${id}`;
async function render({ user, event, certId }) {
  const png = await QRCode.toBuffer(verifyUrl(certId), { width: 140, margin: 1 });
  const doc = new PDFDocument({ size: 'A4', layout: 'landscape', margin: 50 }); const chunks = []; doc.on('data', c => chunks.push(c));
  doc.rect(25, 25, doc.page.width - 50, doc.page.height - 50).lineWidth(3).stroke('#111');
  doc.fontSize(34).fillColor('#111').text('CERTIFICATE OF PARTICIPATION', 0, 110, { align: 'center' })
    .fontSize(14).fillColor('#555').text('This is to certify that', 0, 175, { align: 'center' })
    .fontSize(30).fillColor('#000').text(user.fullName, 0, 205, { align: 'center' })
    .fontSize(14).fillColor('#555').text(`${user.usn ? 'USN ' + user.usn + ' • ' : ''}${user.branch || user.collegeName || ''}`, 0, 250, { align: 'center' })
    .fontSize(16).fillColor('#000').text(`participated in "${event.title}" held on ${new Date(event.startTime).toLocaleDateString('en-IN', { dateStyle: 'long' })} at ${event.venue}.`, 100, 290, { align: 'center', width: doc.page.width - 200 });
  doc.image(png, 60, doc.page.height - 190, { width: 100 }).fontSize(9).fillColor('#555').text(`Certificate ID: ${certId}`, 170, doc.page.height - 130).text(`Verify: ${verifyUrl(certId)}`, 170, doc.page.height - 115);
  doc.end(); await new Promise(r => doc.on('end', r)); return Buffer.concat(chunks);
}
// ONLY registrations with a real Checked-In timestamp get a certificate.
export async function issueCertificate(regId) {
  const reg = await Registration.findOne({ _id: regId, status: 'CONFIRMED', 'checkpoints.0': { $exists: true } });
  if (!reg) return null;
  if (!reg.certificateId) {
    const id = crypto.randomBytes(9).toString('base64url').toUpperCase();
    const got = await Registration.findOneAndUpdate({ _id: reg._id, certificateId: { $exists: false } }, { $set: { certificateId: id, certificateUrl: verifyUrl(id) } }, { new: true });
    if (!got) return null;                                       // another worker issued it
    reg.certificateId = id;
  }
  const [user, event] = await Promise.all([User.findById(reg.userId).lean(), Event.findById(reg.eventId).lean()]);
  const pdf = await render({ user, event, certId: reg.certificateId });
  await sendMail({ to: user.email, subject: `Your certificate – ${event.title}`, html: `<p>Thanks for attending! Certificate ID <b>${reg.certificateId}</b> can be verified at ${verifyUrl(reg.certificateId)}.</p>`, attachments: [{ filename: 'certificate.pdf', content: pdf }] });
  return reg.certificateId;
}
export async function renderCertificateFor(regId) {
  const reg = await Registration.findById(regId); if (!reg?.certificateId) return null;
  const [user, event] = await Promise.all([User.findById(reg.userId).lean(), Event.findById(reg.eventId).lean()]);
  return render({ user, event, certId: reg.certificateId });
}
export async function issueAllForEvent(eventId) {
  const ids = await Registration.find({ eventId, status: 'CONFIRMED', 'checkpoints.0': { $exists: true }, certificateId: { $exists: false } }).select('_id').lean();
  for (const r of ids) enqueue('cert', () => issueCertificate(r._id));
  return ids.length;
}

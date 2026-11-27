import PDFDocument from 'pdfkit';
import QRCode from 'qrcode';
import Registration from '../models/Registration.js';
import Event from '../models/Event.js';
import User from '../models/User.js';
import Team from '../models/Team.js';
import { sendMail } from './mail.service.js';
import { qrTokenFor } from './registration.service.js';

export async function buildPassPdf(reg, event, user, team) {
  const png = await QRCode.toBuffer(qrTokenFor(reg), { errorCorrectionLevel: 'M', width: 360, margin: 1 });
  const doc = new PDFDocument({ size: 'A6', margin: 24 }); const chunks = []; doc.on('data', c => chunks.push(c));
  doc.fontSize(16).text(event.title, { align: 'center' }).moveDown(.3)
    .fontSize(9).fillColor('#555').text(`${new Date(event.startTime).toLocaleString('en-IN')} • ${event.venue}`, { align: 'center' }).moveDown(.6);
  doc.image(png, (doc.page.width - 170) / 2, doc.y, { width: 170 }).moveDown(10.5);
  doc.fillColor('#000').fontSize(12).text(user.fullName, { align: 'center' }).fontSize(9).text(`${user.usn || ''} ${team ? '• Team ' + team.teamName : ''}`, { align: 'center' })
    .moveDown(.5).fontSize(7).fillColor('#777').text('One-time gate pass. Screenshots are detected and rejected.', { align: 'center' });
  doc.end(); await new Promise(r => doc.on('end', r)); return Buffer.concat(chunks);
}
export async function sendPassEmail(regId) {
  const reg = await Registration.findById(regId); if (!reg || reg.status !== 'CONFIRMED') return;
  const [event, user, team] = await Promise.all([Event.findById(reg.eventId).lean(), User.findById(reg.userId).lean(), reg.teamId ? Team.findById(reg.teamId).lean() : null]);
  const pdf = await buildPassPdf(reg, event, user, team);
  await sendMail({ to: user.email, subject: `Your pass: ${event.title}`, html: `<p>Hi ${user.fullName}, you're confirmed! Your pass is attached – works offline.</p>`, attachments: [{ filename: 'campass-pass.pdf', content: pdf }] });
}

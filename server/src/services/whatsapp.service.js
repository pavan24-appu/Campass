// Sends the event pass (QR image + details) through Meta's official WhatsApp Cloud API.
// Does nothing until WHATSAPP_TOKEN and WHATSAPP_PHONE_NUMBER_ID are set on the server.
import QRCode from 'qrcode';
import Registration from '../models/Registration.js';
import Event from '../models/Event.js';
import User from '../models/User.js';
import { signQr } from '../utils/crypto.js';
import { env } from '../config/env.js';

export const whatsappReady = () => Boolean(env.whatsapp.token && env.whatsapp.phoneId);
const STUCK_MS = 2 * 60 * 1000;

async function graph(path, body) {
  const isForm = body instanceof FormData;
  const r = await fetch(`https://graph.facebook.com/${env.whatsapp.version}/${env.whatsapp.phoneId}/${path}`, {
    method: 'POST', signal: AbortSignal.timeout(15000),
    headers: { Authorization: `Bearer ${env.whatsapp.token}`, ...(!isForm && { 'Content-Type': 'application/json' }) },
    body: isForm ? body : JSON.stringify(body),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error?.error_data?.details || j.error?.message || `WhatsApp error ${r.status}`);
  return j;
}

// Template parameters may not contain new lines, tabs or long runs of spaces
const clean = (s) => String(s || '-').replace(/\s+/g, ' ').trim().slice(0, 200) || '-';
export const eventDate = (d) => new Date(d).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', dateStyle: 'medium', timeStyle: 'short' });

// Returns { sent: true } or { sent: false, reason }. `force` allows an admin to send again.
export async function sendWhatsAppPass(regId, { force = false } = {}) {
  if (!whatsappReady()) return { sent: false, reason: 'Automatic WhatsApp sending is not set up on the server' };
  const found = await Registration.findById(regId).lean();
  if (!found || found.status !== 'CONFIRMED') return { sent: false, reason: 'Registration is not confirmed' };
  const user = await User.findById(found.userId).lean();
  if (!user?.whatsappOptIn) return { sent: false, reason: 'This student has not agreed to WhatsApp messages' };
  if (!/^[6-9]\d{9}$/.test(user.phoneNumber || '')) return { sent: false, reason: 'No valid mobile number' };

  // claim first, so two triggers at the same moment send only one message
  const free = [{ 'whatsapp.status': { $nin: ['SENDING', 'SENT'] } }, { 'whatsapp.status': 'SENDING', 'whatsapp.at': { $lt: new Date(Date.now() - STUCK_MS) } }];
  if (force) free.push({ 'whatsapp.status': 'SENT' });
  const reg = await Registration.findOneAndUpdate({ _id: regId, status: 'CONFIRMED', $or: free }, { $set: { 'whatsapp.status': 'SENDING', 'whatsapp.at': new Date() }, $unset: { 'whatsapp.error': 1 } }, { new: true });
  if (!reg) return { sent: false, reason: 'Already sent or being sent' };

  try {
    const event = await Event.findById(reg.eventId).lean();
    const png = await QRCode.toBuffer(signQr({ regId: reg._id, eventId: reg.eventId, userId: reg.userId, teamId: reg.teamId }), { errorCorrectionLevel: 'M', width: 600, margin: 3 });
    const form = new FormData();
    form.append('messaging_product', 'whatsapp'); form.append('type', 'image/png');
    form.append('file', new Blob([png], { type: 'image/png' }), 'pass.png');
    const media = await graph('media', form);
    const res = await graph('messages', {
      messaging_product: 'whatsapp', to: `91${user.phoneNumber}`, type: 'template',
      template: {
        name: env.whatsapp.template, language: { code: env.whatsapp.lang },
        components: [
          { type: 'header', parameters: [{ type: 'image', image: { id: media.id } }] },
          { type: 'body', parameters: [user.fullName, event.title, eventDate(event.startTime), event.venue].map(t => ({ type: 'text', text: clean(t) })) },
        ],
      },
    });
    // "SENT" means WhatsApp accepted the message; delivery happens afterwards
    await Registration.updateOne({ _id: reg._id }, { $set: { 'whatsapp.status': 'SENT', 'whatsapp.at': new Date(), 'whatsapp.messageId': res.messages?.[0]?.id } });
    return { sent: true };
  } catch (e) {
    await Registration.updateOne({ _id: reg._id }, { $set: { 'whatsapp.status': 'FAILED', 'whatsapp.at': new Date(), 'whatsapp.error': String(e.message).slice(0, 300) } });
    console.error('[whatsapp]', e.message);
    return { sent: false, reason: e.message };
  }
}

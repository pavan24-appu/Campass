import nodemailer from 'nodemailer';
// Two ways to send: Brevo's web API (works on Render's free plan) or SMTP (blocked there on ports 25, 465 and 587)
const brevoKey = process.env.BREVO_API_KEY;
const t = process.env.SMTP_HOST ? nodemailer.createTransport({ host: process.env.SMTP_HOST, port: Number(process.env.SMTP_PORT) || 587, auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS } }) : null;
export const mailReady = () => Boolean((brevoKey || t) && process.env.MAIL_FROM);

// "Name <address@example.com>" or just the address
const parseFrom = (v = '') => { const m = v.match(/^\s*"?([^"<]*?)"?\s*<([^>]+)>\s*$/); return m ? { ...(m[1] && { name: m[1] }), email: m[2].trim() } : { email: v.trim() }; };
const list = (v) => String(v).split(',').map(email => ({ email: email.trim() })).filter(x => x.email);

async function brevo({ to, bcc, subject, html, attachments }) {
  const sender = parseFrom(process.env.MAIL_FROM);
  const r = await fetch('https://api.brevo.com/v3/smtp/email', {
    method: 'POST', signal: AbortSignal.timeout(15000),
    headers: { 'api-key': brevoKey, 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({
      sender, subject, htmlContent: html,
      to: bcc ? [sender] : list(to),                       // announcements: addressed to ourselves, students hidden in bcc
      ...(bcc && { bcc: list(bcc) }),
      ...(attachments?.length && { attachment: attachments.map(a => ({ name: a.filename, content: Buffer.from(a.content).toString('base64') })) }),
    }),
  });
  if (!r.ok) throw new Error(`Email service refused the message (${r.status}): ${(await r.text()).slice(0, 300)}`);
}
export async function sendMail(message) {
  if (!mailReady()) return console.log('[mail:dev]', message.to, message.subject);
  if (brevoKey) return brevo(message);
  await t.sendMail({ from: process.env.MAIL_FROM, ...message });
}

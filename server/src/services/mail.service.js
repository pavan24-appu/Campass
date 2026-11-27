import nodemailer from 'nodemailer';
const t = process.env.SMTP_HOST ? nodemailer.createTransport({ host: process.env.SMTP_HOST, port: Number(process.env.SMTP_PORT) || 587, auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS } }) : null;
export async function sendMail({ to, subject, html, attachments }) {
  if (!t) return console.log('[mail:dev]', to, subject);
  await t.sendMail({ from: process.env.MAIL_FROM, to, subject, html, attachments });
}

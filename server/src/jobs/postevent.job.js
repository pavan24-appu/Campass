import cron from 'node-cron';
import Event from '../models/Event.js';
import Registration from '../models/Registration.js';
import User from '../models/User.js';
import { sendMail } from '../services/mail.service.js';
import { issueAllForEvent } from '../services/certificate.service.js';
import { env } from '../config/env.js';
// Every 5 min: events whose end time passed -> feedback prompt + scan-gated certificates (once per event)
export const startPostEventJobs = () => cron.schedule('*/5 * * * *', async () => {
  const done = await Event.find({ approvalStatus: 'APPROVED', endTime: { $lt: new Date() }, feedbackPromptSent: false }).limit(10);
  for (const ev of done) {
    const claimed = await Event.findOneAndUpdate({ _id: ev._id, feedbackPromptSent: false }, { feedbackPromptSent: true }); if (!claimed) continue;
    const regs = await Registration.find({ eventId: ev._id, status: 'CONFIRMED', 'checkpoints.0': { $exists: true } }).select('userId').lean();
    const users = await User.find({ _id: { $in: regs.map(r => r.userId) } }).select('email fullName').lean();
    for (const u of users) await sendMail({ to: u.email, subject: `How was ${ev.title}? (30 sec)`, html: `<p>Hi ${u.fullName}, <a href="${env.baseUrl}/feedback/${ev._id}">rate the event</a> – your certificate is on its way.</p>` }).catch(() => {});
    await issueAllForEvent(ev._id);
  }
});

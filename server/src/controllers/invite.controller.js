// WhatsApp invitations that an admin or organiser sends from their own WhatsApp.
// The server only supplies the list and each pass link; the message is sent by the person, on their device.
import Event from '../models/Event.js';
import Registration from '../models/Registration.js';
import { HttpError } from '../utils/async.js';
import { signPassLink } from '../utils/passLink.js';
import { eventDate } from '../services/whatsapp.service.js';

const isId = (v) => /^[a-f0-9]{24}$/i.test(v);
const open = () => ({ approvalStatus: 'APPROVED', endTime: { $gt: new Date() } });   // published and not over

// GET /api/invites/events
export async function events(_req, res) {
  res.json({ events: await Event.find(open()).select('title venue startTime').sort({ startTime: 1 }).limit(300).lean() });
}

// GET /api/invites/events/:id – confirmed participants only, with just what is needed to invite them
export async function recipients(req, res) {
  const event = isId(req.params.id) && await Event.findOne({ _id: req.params.id, ...open() }).lean();
  if (!event) throw new HttpError(404, 'This event is not open for invitations');
  const regs = await Registration.find({ eventId: event._id, status: 'CONFIRMED' }).sort({ createdAt: 1 })
    .populate('userId', 'fullName usn phoneNumber').populate('teamId', 'teamName').lean();
  const base = `${req.protocol}://${req.get('host')}/api/public/pass/`;
  res.json({
    event: { _id: event._id, title: event.title, venue: event.venue, date: eventDate(event.startTime) },
    recipients: regs.filter(r => r.userId).map(r => ({
      _id: r._id, name: r.userId.fullName, usn: r.userId.usn, phone: r.userId.phoneNumber, team: r.teamId?.teamName,
      passUrl: base + signPassLink(r._id, event.endTime), invite: r.invite?.at ? { at: r.invite.at, byName: r.invite.byName } : null,
    })),
  });
}

// POST /api/invites/registrations/:id/opened – remembers who opened the chat, to avoid double invitations
export async function opened(req, res) {
  const reg = isId(req.params.id) && await Registration.findOne({ _id: req.params.id, status: 'CONFIRMED' }).select('eventId').lean();
  if (!reg || !await Event.exists({ _id: reg.eventId, ...open() })) throw new HttpError(404, 'Registration not found');
  const invite = { at: new Date(), byName: req.user.fullName };
  await Registration.updateOne({ _id: reg._id }, { $set: { invite } });
  res.json({ invite });
}

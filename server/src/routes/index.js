import { Router } from 'express';
import { wrap } from '../utils/async.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import auth from './auth.routes.js'; import regs from './registration.routes.js'; import pays from './payment.routes.js'; import teams from './team.routes.js';
import * as e from '../controllers/event.controller.js'; import * as m from '../controllers/misc.controller.js'; import * as p from '../controllers/payment.controller.js'; import * as a from '../controllers/adminEvent.controller.js';
import * as ppl from '../controllers/people.controller.js';
import * as notice from '../controllers/notice.controller.js'; import * as inv from '../controllers/invite.controller.js';
const api = Router();
api.use('/auth', auth); api.use('/registrations', regs); api.use('/payments', pays); api.use('/teams', teams);
api.get('/certificates/verify/:id', wrap(m.verifyCertificate));                            // public, minimal data
api.get('/public/pass/:token', wrap(ppl.passPage)); api.get('/public/pass/:token/qr.png', wrap(ppl.passImage));   // signed link, no sign-in
api.use(requireAuth);
// events
api.get('/events', wrap(e.listEvents)); api.get('/events/:id', wrap(e.getEvent));
api.post('/events/:id/bookmark', wrap(e.bookmark)); api.post('/events/:id/feedback', wrap(e.rate));
api.get('/announcements', wrap(m.feed));
api.get('/certificates/mine', wrap(m.myCertificates)); api.get('/certificates/:regId/pdf', wrap(m.certificatePdf));
// organizer
const org = [requireRole('ORGANIZER', 'ADMIN')];
api.get('/organizer/events/:id/stats', ...org, wrap(e.stats)); api.post('/organizer/events/:id/kill-switch', ...org, wrap(e.killSwitch));
api.post('/organizer/events/:id/broadcast', ...org, wrap(e.broadcast)); api.post('/organizer/events/:id/resync', ...org, wrap(e.resync));
api.get('/organizer/events/:id/export.csv', ...org, wrap(e.exportCsv)); api.post('/organizer/events/:id/certificates', ...org, wrap(e.sendCertificates));
// UPI payment verification
api.get('/organizer/events/:id/participants', ...org, wrap(ppl.organizerParticipants));
api.get('/organizer/payments', ...org, wrap(p.reviewQueue)); api.post('/organizer/payments/:id/decision', ...org, wrap(p.review));
// scanner: the ONLY thing a volunteer can reach besides their own profile
const gate = [requireRole('VOLUNTEER', 'ORGANIZER', 'ADMIN')];
api.post('/scanner/scan', ...gate, wrap(m.scan)); api.get('/scanner/events', ...gate, wrap(m.scannerEvents)); api.get('/scanner/logs/:eventId', ...gate, wrap(m.logs));
// admin
const adm = [requireRole('ADMIN')];
// only admins can create or change events
api.post('/events', ...adm, wrap(e.createEvent)); api.patch('/events/:id', ...adm, wrap(e.updateEvent)); api.post('/events/:id/submit', ...adm, wrap(e.submitForApproval));
api.get('/admin/events', ...adm, wrap(a.listAll)); api.post('/admin/events', ...adm, wrap(a.create)); api.put('/admin/events/:id', ...adm, wrap(a.update));
api.post('/admin/events/:id/publish', ...adm, wrap(a.publish)); api.delete('/admin/events/:id', ...adm, wrap(a.remove));
api.get('/admin/events/pending', ...adm, wrap(e.pendingEvents)); api.post('/admin/events/:id/decision', ...adm, wrap(e.decide));
api.post('/admin/roles', ...adm, wrap(m.setRole)); api.post('/admin/announcements', ...adm, wrap(m.globalAnnounce));
// admin only: manage notifications
api.get('/admin/announcements', ...adm, wrap(notice.list)); api.put('/admin/announcements/:id', ...adm, wrap(notice.update)); api.delete('/admin/announcements/:id', ...adm, wrap(notice.remove));
// WhatsApp invitations: admins and organisers
api.get('/invites/events', ...org, wrap(inv.events)); api.get('/invites/events/:id', ...org, wrap(inv.recipients)); api.post('/invites/registrations/:id/opened', ...org, wrap(inv.opened));
// who registered: admins and volunteers
const staff = [requireRole('ADMIN', 'VOLUNTEER')];
api.get('/staff/events', ...staff, wrap(ppl.staffEvents)); api.get('/staff/events/:id/participants', ...staff, wrap(ppl.participants));
// admin only: every account, and sending passes by hand
api.get('/admin/users', ...adm, wrap(ppl.allUsers)); api.post('/admin/registrations/:id/whatsapp', ...adm, wrap(ppl.sendPass));
export default api;

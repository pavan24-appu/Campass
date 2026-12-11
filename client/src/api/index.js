import * as M from '../mock/data.js';
export const MOCK = import.meta.env.VITE_USE_MOCK === 'true';
const BASE = import.meta.env.VITE_API_URL;
let token = localStorage.getItem('campass_token');
export const setToken = (t) => { token = t; t ? localStorage.setItem('campass_token', t) : localStorage.removeItem('campass_token'); };
export class ApiError extends Error { constructor(s, b) { super(b?.error || 'Request failed'); this.status = s; this.body = b; } }
async function http(path, { method = 'GET', body } = {}) {
  const r = await fetch(BASE + path, { method, headers: { 'Content-Type': 'application/json', ...(token && { Authorization: `Bearer ${token}` }) }, body: body && JSON.stringify(body) });
  const j = await r.json().catch(() => ({})); if (!r.ok) throw new ApiError(r.status, j); return j;
}
const wait = (v, ms = 250) => new Promise(r => setTimeout(() => r(structuredClone(v)), ms));
const pick = (real, mock) => (MOCK ? mock() : real());
// Protected files need the sign-in token, so fetch them and save the result
async function download(path, filename) {
  const r = await fetch(BASE + path, { headers: { Authorization: `Bearer ${token}` } });
  if (!r.ok) throw new ApiError(r.status, await r.json().catch(() => ({})));
  const url = URL.createObjectURL(await r.blob()); const a = document.createElement('a'); a.href = url; a.download = filename; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}
export const api = {
  me: () => pick(() => http('/auth/me'), () => wait({ user: M.mockUser, onboarding: { missing: [] } })),
  google: (idToken, studentType, collegeName) => http('/auth/google', { method: 'POST', body: { idToken, studentType, collegeName } }),
  register: (b) => http('/auth/register', { method: 'POST', body: b }),
  login: (b) => http('/auth/login', { method: 'POST', body: b }),
  forgotPassword: (email) => pick(() => http('/auth/forgot-password', { method: 'POST', body: { email } }), () => wait({ ok: true })),
  resetPassword: (b) => pick(() => http('/auth/reset-password', { method: 'POST', body: b }), () => wait({ token: 'mock', user: M.mockUser })),
  onboard: (b) => pick(() => http('/auth/onboarding', { method: 'PATCH', body: b }), () => wait({ user: { ...M.mockUser, ...b } })),
  passport: (b) => pick(() => http('/auth/passport', { method: 'PATCH', body: b }), () => wait({ user: { ...M.mockUser, ...b } })),
  confirmSemester: (action, semester) => pick(() => http('/auth/confirm-semester', { method: 'POST', body: { action, semester } }), () => wait({ ok: 1 })),
  events: (q = {}) => pick(() => http('/events?' + new URLSearchParams(q)), () => wait({ events: M.mockEvents })),
  event: (id) => pick(() => http(`/events/${id}`), () => wait({ event: M.mockEvents.find(e => e._id === id) })),
  oneTap: (b) => pick(() => http('/registrations/one-tap', { method: 'POST', body: b }), () => wait({ registration: { _id: 'rX', status: 'CONFIRMED' }, undoUntil: new Date(Date.now() + 5000).toISOString() })),
  undo: (id) => pick(() => http(`/registrations/${id}/undo`, { method: 'POST' }), () => wait({ ok: 1 })),
  myRegs: () => pick(() => http('/registrations/mine'), () => wait({ registrations: M.mockRegs })),
  announcements: () => pick(() => http('/announcements'), () => wait({ announcements: M.mockAnnouncements })),
  createOrder: (registrationId, couponCode) => pick(() => http('/payments/order', { method: 'POST', body: { registrationId, couponCode } }),
    () => wait({ paymentId: 'pm1', status: 'CREATED', amount: 19900, upiId: 'demo@upi', payeeName: 'Demo', name: 'Demo event', intent: false, upiUri: 'upi://pay?pa=demo@upi&pn=Demo&am=199.00&cu=INR' })),
  submitUtr: (paymentId, utr) => http(`/payments/${paymentId}/utr`, { method: 'POST', body: { utr } }),
  reviewQueue: () => pick(() => http('/organizer/payments'), () => wait({ payments: [] })),
  reviewPayment: (id, b) => http(`/organizer/payments/${id}/decision`, { method: 'POST', body: b }),
  myTeam: (eventId) => pick(() => http(`/teams/my/${eventId}`), () => wait({ team: null })),
  download,
  payments: () => pick(() => http('/payments/mine'), () => wait({ payments: [], teams: [] })),
  createTeam: (b) => pick(() => http('/teams', { method: 'POST', body: b }), () => wait({ team: { _id: 'tm1', inviteCode: 'K7Q2ZP', members: [{}], minSize: 2, maxSize: 4 }, joinUrl: location.origin + '/join/K7Q2ZP' })),
  invite: (code) => pick(() => http(`/teams/invite/${code}`), () => wait({ team: { teamName: 'Null Pointers', leader: 'Aditya Tiwari', size: 2, maxSize: 4 }, event: M.mockEvents[3] })),
  joinTeam: (code) => pick(() => http('/teams/join', { method: 'POST', body: { code } }), () => wait({ team: {} })),
  teamCheckout: (id) => pick(() => http(`/teams/${id}/checkout`, { method: 'POST' }), () => wait({ registrationId: 'rT', lockExpiresAt: new Date(Date.now() + 420000) })),
  pool: (eventId) => pick(() => http(`/teams/pool/${eventId}`), () => wait({ pool: M.mockPool })),
  submitProject: (teamId, b) => http(`/teams/${teamId}/submission`, { method: 'PATCH', body: b }),
  scan: (b) => http('/scanner/scan', { method: 'POST', body: b }),
  scannerEvents: () => pick(() => http('/scanner/events'), () => wait({ events: M.mockEvents.slice(0, 2).map(e => ({ ...e, checkpoints: ['Main Gate', 'Workshop Hall', 'Food/Swag Counter'] })) })),
  stats: (id) => pick(() => http(`/organizer/events/${id}/stats`), () => wait({ confirmed: 86, checkedIn: 51, checkInPct: 59, revenueINR: 17114, availableSeats: 34, capacity: 120, registrationOpen: true, perDay: [{ _id: 'D1', n: 12 }, { _id: 'D2', n: 30 }, { _id: 'D3', n: 44 }] })),
  killSwitch: (id, open) => pick(() => http(`/organizer/events/${id}/kill-switch`, { method: 'POST', body: { open } }), () => wait({ registrationOpen: open })),
  broadcast: (id, b) => pick(() => http(`/organizer/events/${id}/broadcast`, { method: 'POST', body: b }), () => wait({ ok: 1 })),
  resync: (id) => pick(() => http(`/organizer/events/${id}/resync`, { method: 'POST' }), () => wait({ pushed: 3, failed: 0, total: 3, sheetUrl: '#' })),
  adminEvents: () => pick(() => http('/admin/events'), () => wait({ events: M.mockEvents.map(e => ({ ...e, approvalStatus: 'APPROVED', registrations: 0 })) })),
  createEvent: (b) => pick(() => http('/admin/events', { method: 'POST', body: b }), () => wait({ event: b })),
  updateEvent: (id, b) => pick(() => http(`/admin/events/${id}`, { method: 'PUT', body: b }), () => wait({ event: b })),
  publishEvent: (id, b) => pick(() => http(`/admin/events/${id}/publish`, { method: 'POST', body: b }), () => wait({ ok: 1 })),
  deleteEvent: (id) => pick(() => http(`/admin/events/${id}`, { method: 'DELETE' }), () => wait({ ok: 1 })),
  setRole: (b) => pick(() => http('/admin/roles', { method: 'POST', body: b }), () => wait({ user: b })),
  announce: (b) => pick(() => http('/admin/announcements', { method: 'POST', body: b }), () => wait({ ok: 1 })),
  notices: () => pick(() => http('/admin/announcements'), () => wait({ announcements: M.mockAnnouncements.map(x => ({ ...x, scope: 'GLOBAL' })) })),
  updateNotice: (id, b) => pick(() => http(`/admin/announcements/${id}`, { method: 'PUT', body: b }), () => wait({ ok: 1 })),
  deleteNotice: (id) => pick(() => http(`/admin/announcements/${id}`, { method: 'DELETE' }), () => wait({ ok: 1 })),
  inviteEvents: () => pick(() => http('/invites/events'), () => wait({ events: M.mockEvents })),
  inviteList: (id) => pick(() => http(`/invites/events/${id}`), () => wait({ event: { title: M.mockEvents[0].title, venue: M.mockEvents[0].venue, date: '30 Nov 2026, 4:00 pm' }, recipients: [
    { _id: 'r1', name: 'Asha Rao', usn: '01JST25UCS001', phone: '9876543210', passUrl: 'https://example.com/pass/1', invite: null }, { _id: 'r2', name: 'Vikram Shetty', usn: '01JST25UCS002', phone: '9123456780', passUrl: 'https://example.com/pass/2', invite: null }] })),
  inviteOpened: (id) => pick(() => http(`/invites/registrations/${id}/opened`, { method: 'POST' }), () => wait({ invite: { at: new Date().toISOString(), byName: 'You' } })),
  staffEvents: () => pick(() => http('/staff/events'), () => wait({ events: M.mockEvents.map(e => ({ ...e, counts: {} })) })),
  organizerParticipants: (id) => pick(() => http(`/organizer/events/${id}/participants`), () => wait({ participants: [] })),
  participants: (id) => pick(() => http(`/staff/events/${id}/participants`), () => wait({ participants: [] })),
  allUsers: () => pick(() => http('/admin/users'), () => wait({ users: [] })),
  sendWhatsApp: (id) => pick(() => http(`/admin/registrations/${id}/whatsapp`, { method: 'POST' }), () => wait({ sent: true })),
  pending: () => pick(() => http('/admin/events/pending'), () => wait({ events: [{ ...M.mockEvents[2], approvalStatus: 'PENDING_APPROVAL', venueClashes: [{ title: 'Alumni Meet', startTime: M.mockEvents[2].startTime, endTime: M.mockEvents[2].endTime }] }, { ...M.mockEvents[1], approvalStatus: 'PENDING_APPROVAL', venueClashes: [] }] })),
  decide: (id, b) => pick(() => http(`/admin/events/${id}/decision`, { method: 'POST', body: b }), () => wait({ ok: 1 })),
  certificates: () => pick(() => http('/certificates/mine'), () => wait({ certificates: [] })),
  bookmark: (id) => pick(() => http(`/events/${id}/bookmark`, { method: 'POST' }), () => wait({ bookmarked: true })),
};

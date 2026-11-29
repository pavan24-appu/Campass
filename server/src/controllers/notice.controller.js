// Admin only: list, edit, hide and delete notifications
import { z } from 'zod';
import Announcement from '../models/Announcement.js';
import { HttpError } from '../utils/async.js';

const find = async (id) => {
  const a = /^[a-f0-9]{24}$/i.test(id) && await Announcement.findById(id);
  if (!a) throw new HttpError(404, 'Notification not found. It may already be deleted.');
  return a;
};

// GET /api/admin/announcements
export async function list(_req, res) {
  const a = await Announcement.find().sort({ createdAt: -1 }).limit(300).populate('eventId', 'title').populate('createdBy', 'fullName').lean();
  res.json({ announcements: a.map(x => ({
    _id: x._id, message: x.message, urgent: !!x.urgent, hidden: !!x.hidden, scope: x.scope, createdAt: x.createdAt, editedAt: x.editedAt,
    event: x.eventId?.title, author: x.createdBy?.fullName,
  })) });
}

// PUT /api/admin/announcements/:id
export async function update(req, res) {
  const b = z.object({ message: z.string().trim().min(3).max(600).optional(), urgent: z.boolean().optional(), hidden: z.boolean().optional() }).parse(req.body);
  const a = await find(req.params.id);
  if ((b.message !== undefined && b.message !== a.message) || (b.urgent !== undefined && b.urgent !== a.urgent)) a.editedAt = new Date();
  a.set(b); await a.save();
  res.json({ ok: true });
}

// DELETE /api/admin/announcements/:id
export async function remove(req, res) {
  await (await find(req.params.id)).deleteOne();
  res.json({ ok: true });
}

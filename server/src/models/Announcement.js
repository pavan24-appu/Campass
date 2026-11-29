import mongoose from 'mongoose';
const s = new mongoose.Schema({
  scope: { type: String, enum: ['GLOBAL', 'EVENT'], required: true },
  eventId: { type: mongoose.Schema.Types.ObjectId, ref: 'Event' },
  message: { type: String, required: true, maxlength: 600 }, urgent: { type: Boolean, default: false },
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  hidden: { type: Boolean, default: false }, editedAt: Date,
}, { timestamps: { createdAt: true, updatedAt: false } });
s.index({ scope: 1, createdAt: -1 }); s.index({ eventId: 1, createdAt: -1 });
export default mongoose.model('Announcement', s);

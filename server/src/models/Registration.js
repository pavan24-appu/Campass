import mongoose from 'mongoose';
const cp = new mongoose.Schema({ name: String, at: Date, volunteerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' }, volunteerName: String }, { _id: false });
const s = new mongoose.Schema({
  eventId: { type: mongoose.Schema.Types.ObjectId, ref: 'Event', required: true },
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  teamId: { type: mongoose.Schema.Types.ObjectId, ref: 'Team' },
  status: { type: String, enum: ['PENDING_PAYMENT', 'CONFIRMED', 'WAITLISTED', 'CANCELLED'], required: true },
  lockExpiresAt: Date,                                   // 7-minute seat hold for PENDING_PAYMENT
  customAnswers: mongoose.Schema.Types.Mixed,
  qrTokenHash: String,                                   // sha256 of the signed token; raw token is never stored
  checkpoints: [cp],
  syncedToSheet: { type: Boolean, default: false }, sheetRowNumber: Number, flatRowNumber: Number,
  certificateUrl: String, certificateId: { type: String, index: true, sparse: true },
  feedback: { rating: Number, comment: String, at: Date },
  invite: { at: Date, byName: String },                              // last WhatsApp invitation opened by a staff member
  whatsapp: { status: { type: String, enum: ['SENDING', 'SENT', 'FAILED'] }, at: Date, error: String, messageId: String },
  finalizeAt: Date,                                      // undo window for free solo registrations
}, { timestamps: true });
// one ACTIVE registration per student per event (cancelled records excluded)
s.index({ eventId: 1, userId: 1 }, { unique: true, partialFilterExpression: { status: { $in: ['PENDING_PAYMENT', 'CONFIRMED', 'WAITLISTED'] } } });
s.index({ status: 1, lockExpiresAt: 1 });
s.index({ eventId: 1, status: 1, createdAt: 1 });
s.index({ teamId: 1 });
s.index({ syncedToSheet: 1, status: 1 });
export default mongoose.model('Registration', s);

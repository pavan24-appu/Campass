import mongoose from 'mongoose';
// Direct UPI: money goes straight to the payee's UPI ID. A payment counts only after an organizer verifies the UTR.
const s = new mongoose.Schema({
  registrationId: { type: mongoose.Schema.Types.ObjectId, ref: 'Registration', required: true },
  teamId: { type: mongoose.Schema.Types.ObjectId, ref: 'Team' },
  eventId: { type: mongoose.Schema.Types.ObjectId, ref: 'Event', required: true },
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  ref: { type: String, required: true, unique: true },                 // our reference, shown in the UPI note
  upiId: { type: String, required: true },                             // payee UPI ID used for this payment
  utr: String,                                                         // 12-digit bank reference typed by the student
  amount: { type: Number, required: true },                            // paise
  currency: { type: String, default: 'INR' },
  couponCode: String, discount: { type: Number, default: 0 },
  status: { type: String, enum: ['CREATED', 'SUBMITTED', 'CAPTURED', 'REJECTED', 'REFUNDED'], default: 'CREATED' },
  submittedAt: Date, processedAt: Date, reviewedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' }, rejectReason: String,
  receiptUrl: String, receiptNo: String,
}, { timestamps: true });
s.index({ userId: 1, createdAt: -1 });
// One open payment per registration (stops duplicates from double taps)
s.index({ registrationId: 1 }, { unique: true, partialFilterExpression: { status: { $in: ['CREATED', 'SUBMITTED', 'REJECTED'] } } });
s.index({ eventId: 1, status: 1 });
// One UTR can back only one live payment (stops reuse of the same transaction).
s.index({ utr: 1 }, { unique: true, partialFilterExpression: { status: { $in: ['SUBMITTED', 'CAPTURED'] } } });
export default mongoose.model('Payment', s);

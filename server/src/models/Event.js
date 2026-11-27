import mongoose from 'mongoose';
const s = new mongoose.Schema({
  title: { type: String, required: true, trim: true }, description: String, posterUrl: String, rulebookUrl: String,
  clubName: String, organizerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  coordinator: { name: String, phone: String, email: String },
  type: { type: String, enum: ['SOLO', 'TEAM', 'HACKATHON'], required: true, index: true },
  approvalStatus: { type: String, enum: ['DRAFT', 'PENDING_APPROVAL', 'APPROVED', 'REJECTED'], default: 'DRAFT', index: true },
  rejectionReason: String,
  venue: { type: String, required: true }, startTime: { type: Date, required: true }, endTime: { type: Date, required: true },
  capacity: { type: Number, required: true, min: 1 },              // seats (SOLO) or team slots (TEAM/HACKATHON)
  availableSeats: { type: Number, required: true, min: 0 },
  fee: { type: Number, default: 0, min: 0 },                       // INR; per person (SPLIT_PAY) or per team (LEADER_PAY)
  paymentModes: [{ type: String, enum: ['LEADER_PAY', 'SPLIT_PAY'] }],
  minTeamSize: { type: Number, default: 1 }, maxTeamSize: { type: Number, default: 1 },
  promoCodes: [{ code: String, percentOff: Number, flatOff: Number, validTill: Date, maxUses: Number, used: { type: Number, default: 0 } }],
  customQuestions: [{ key: String, label: String, type: { type: String, enum: ['text', 'boolean', 'select'], default: 'text' }, options: [String], required: Boolean }],
  checkpoints: { type: [String], default: ['Main Gate'] },
  registrationOpen: { type: Boolean, default: true },              // kill switch
  googleSheetId: String,
  upiId: String, upiName: String,                        // optional: overrides the UPI_ID server setting
  feedbackPromptSent: { type: Boolean, default: false },
  hackathon: {
    prizePool: Number, tracks: [String],
    phase: { type: String, enum: ['REGISTRATION_OPEN', 'SHORTLISTING', 'LIVE', 'ENDED'], default: 'REGISTRATION_OPEN' },
    problemStatements: [{ title: String, body: String }], rubric: [{ criterion: String, weight: Number }],
    timeline: [{ label: String, at: Date }],
  },
}, { timestamps: true });
s.index({ approvalStatus: 1, startTime: 1 });
s.index({ venue: 1, startTime: 1, endTime: 1 });
s.index({ type: 1, approvalStatus: 1, startTime: 1 });
export default mongoose.model('Event', s);

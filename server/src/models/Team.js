import mongoose from 'mongoose';
const s = new mongoose.Schema({
  eventId: { type: mongoose.Schema.Types.ObjectId, ref: 'Event', required: true },
  teamName: { type: String, required: true, trim: true },
  inviteCode: { type: String, required: true, uppercase: true },   // 6 chars
  leaderId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  members: [{ userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' }, joinedAt: { type: Date, default: Date.now }, paid: { type: Boolean, default: false } }],
  minSize: Number, maxSize: Number,
  paymentMode: { type: String, enum: ['LEADER_PAY', 'SPLIT_PAY'], default: 'LEADER_PAY' },
  lockStatus: { type: String, enum: ['OPEN', 'CHECKOUT', 'LOCKED'], default: 'OPEN' },    // LOCKED => roster frozen
  track: String, assignedTable: String, sheetRow: Number,
  submissionLinks: { github: String, demo: String, slides: String, submittedAt: Date },
}, { timestamps: true });
s.index({ inviteCode: 1 }, { unique: true });
s.index({ eventId: 1, teamName: 1 }, { unique: true });
s.index({ eventId: 1, 'members.userId': 1 });
export default mongoose.model('Team', s);

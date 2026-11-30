import mongoose from 'mongoose';
const squad = new mongoose.Schema({ name: String, members: [{ userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' }, name: String, usn: String }] });
const s = new mongoose.Schema({
  googleId: { type: String, index: true, sparse: true },
  passwordHash: { type: String, select: false },         // email + password sign-in
  email: { type: String, required: true, lowercase: true, trim: true, unique: true },
  isInternal: { type: Boolean, default: true },
  role: { type: String, enum: ['STUDENT', 'ORGANIZER', 'VOLUNTEER', 'ADMIN'], default: 'STUDENT', index: true },
  // Student Passport (name and USN are saved at sign-up and then locked)
  fullName: String, usn: { type: String, uppercase: true }, branch: String, semester: Number,
  collegeName: String,                                   // external students
  photoUrl: String,
  phoneNumber: { type: String, match: /^[6-9]\d{9}$/ },
  githubUrl: String, linkedinUrl: String, tshirtSize: { type: String, enum: ['XS', 'S', 'M', 'L', 'XL', 'XXL'] },
  skills: [{ type: String, enum: ['Frontend', 'Backend', 'UI/UX', 'Pitching', 'ML', 'Hardware'] }],
  lookingForTeam: { type: Boolean, default: false },
  savedSquads: [squad],
  bookmarks: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Event' }],
  isProfileComplete: { type: Boolean, default: false },
  semesterConfirmedAt: Date,
  clubId: String,
  whatsappOptIn: { type: Boolean, default: false },      // student agreed to receive passes on WhatsApp
  lastLoginAt: Date,
  passwordChangedAt: Date,                               // sign-ins older than this stop working
  reset: { type: { codeHash: String, expires: Date, attempts: Number, sentAt: Date, windowStart: Date, sent: Number }, select: false },
}, { timestamps: true });
s.index({ usn: 1 }, { unique: true, sparse: true });
s.index({ lookingForTeam: 1, skills: 1 });
export default mongoose.model('User', s);

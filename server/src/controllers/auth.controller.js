import bcrypt from 'bcryptjs';
import { OAuth2Client } from 'google-auth-library';
import { z } from 'zod';
import User from '../models/User.js';
import { env } from '../config/env.js';
import { HttpError } from '../utils/async.js';
import { signSession } from '../middleware/auth.js';
const google = new OAuth2Client(env.googleClientId);
const publicUser = (u) => { const o = u.toObject(); delete o.googleId; delete o.passwordHash; delete o.reset; return o; };
export const session = (user) => ({ token: signSession(user), user: publicUser(user), onboarding: onboardingState(user) });

const email = z.string().trim().toLowerCase().email().max(120);
const usn = z.string().trim().toUpperCase().regex(/^[0-9A-Z]{6,20}$/, 'USN: 6–20 letters and numbers, no spaces');
const phone = z.string().regex(/^[6-9]\d{9}$/, 'Enter a 10-digit Indian mobile number');
const fullName = z.string().trim().min(2).max(80);

// Internal = our own college. If COLLEGE_EMAIL_DOMAINS is empty, any email may register as internal.
function checkDomain(address, isInternal) {
  if (isInternal && env.collegeDomains.length && !env.collegeDomains.includes(address.split('@')[1]))
    throw new HttpError(403, 'Use your college email, or choose "Other college"', { code: 'NOT_INSTITUTIONAL' });
}
async function ensureUsnFree(value, ownId) {
  if (await User.exists({ usn: value, ...(ownId && { _id: { $ne: ownId } }) })) throw new HttpError(409, 'This USN is already registered. Contact the help desk.', { code: 'USN_TAKEN' });
}

// POST /api/auth/register – creates the student record (name, USN, ...) on first sign-up
export async function register(req, res) {
  const b = z.object({
    email, password: z.string().min(8, 'Password needs at least 8 characters').max(72), fullName, phoneNumber: phone,
    studentType: z.enum(['INTERNAL', 'EXTERNAL']).default('INTERNAL'), usn: usn.optional(),
    collegeName: z.string().trim().max(120).optional(), branch: z.string().trim().max(80).optional(), semester: z.number().int().min(1).max(8).optional(),
    whatsappOptIn: z.boolean().optional(),
  }).strict().parse(req.body);
  const isInternal = b.studentType === 'INTERNAL';
  checkDomain(b.email, isInternal);
  if (isInternal && !b.usn) throw new HttpError(400, 'Enter your USN');
  if (!isInternal && !b.collegeName) throw new HttpError(400, 'Enter your college name');
  if (await User.exists({ email: b.email })) throw new HttpError(409, 'An account with this email already exists. Sign in instead.', { code: 'EMAIL_TAKEN' });
  if (b.usn) await ensureUsnFree(b.usn);
  const { password, studentType, ...profile } = b;
  const user = await User.create({ ...profile, isInternal, passwordHash: await bcrypt.hash(password, 10), isProfileComplete: true, semesterConfirmedAt: new Date(), lastLoginAt: new Date() });
  res.status(201).json(session(user));
}
// POST /api/auth/login { email, password }
export async function login(req, res) {
  const b = z.object({ email, password: z.string().min(1).max(72) }).parse(req.body);
  const user = await User.findOne({ email: b.email }).select('+passwordHash');
  if (!user?.passwordHash || !(await bcrypt.compare(b.password, user.passwordHash))) throw new HttpError(401, 'Wrong email or password');
  await User.updateOne({ _id: user._id }, { lastLoginAt: new Date() });
  res.json(session(user));
}
// POST /api/auth/google { idToken, studentType, collegeName? } – optional, only if GOOGLE_CLIENT_ID is set
export async function googleSignIn(req, res) {
  if (!env.googleClientId) throw new HttpError(404, 'Google sign-in is not enabled');
  const { idToken, studentType = 'INTERNAL', collegeName } = z.object({
    idToken: z.string().min(20), studentType: z.enum(['INTERNAL', 'EXTERNAL']).optional(), collegeName: z.string().max(120).optional(),
  }).parse(req.body);
  const p = (await google.verifyIdToken({ idToken, audience: env.googleClientId })).getPayload();
  if (!p?.email_verified) throw new HttpError(401, 'Google email not verified');
  const address = p.email.toLowerCase();
  let user = await User.findOne({ email: address }).select('+passwordHash');
  // Password sign-ups do not verify email ownership, so never merge them with a Google identity automatically.
  if (user?.passwordHash && !user.googleId) throw new HttpError(409, 'Sign in with your email and password');
  if (!user) {
    const isInternal = studentType === 'INTERNAL'; checkDomain(address, isInternal);
    user = await User.create({ email: address, googleId: p.sub, fullName: p.name, photoUrl: p.picture, isInternal, collegeName: isInternal ? undefined : collegeName || undefined });
  }
  await User.updateOne({ _id: user._id }, { lastLoginAt: new Date() });
  res.json(session(user));
}

function onboardingState(user) {
  const missing = [];
  if (user.isInternal && !user.usn) missing.push('usn');
  if (!user.isInternal && !user.collegeName) missing.push('collegeName');
  if (!user.phoneNumber) missing.push('phoneNumber');
  return { missing, isProfileComplete: missing.length === 0 };
}

// PATCH /api/auth/onboarding – fills gaps (used after Google sign-in). A saved USN cannot be changed here.
export async function completeOnboarding(req, res) {
  const b = z.object({ phoneNumber: phone.optional(), collegeName: z.string().max(120).optional(), fullName: fullName.optional(), usn: usn.optional() }).parse(req.body);
  const u = req.user;
  if (b.usn && !u.usn) { await ensureUsnFree(b.usn, u._id); u.usn = b.usn; if (b.fullName) u.fullName = b.fullName; }
  if (b.phoneNumber) u.phoneNumber = b.phoneNumber;
  if (!u.isInternal) { if (b.collegeName) u.collegeName = b.collegeName; if (b.fullName) u.fullName = b.fullName; }
  u.isProfileComplete = onboardingState(u).missing.length === 0;
  await u.save(); res.json({ user: publicUser(u), onboarding: onboardingState(u) });
}

// PATCH /api/auth/passport  – ONLY editable optional fields; verified identity fields are immutable here
export async function updatePassport(req, res) {
  const b = z.object({
    phoneNumber: z.string().regex(/^[6-9]\d{9}$/).optional(), githubUrl: z.string().url().or(z.literal('')).optional(),
    linkedinUrl: z.string().url().or(z.literal('')).optional(), tshirtSize: z.enum(['XS', 'S', 'M', 'L', 'XL', 'XXL']).optional(),
    skills: z.array(z.enum(['Frontend', 'Backend', 'UI/UX', 'Pitching', 'ML', 'Hardware'])).max(6).optional(), lookingForTeam: z.boolean().optional(), whatsappOptIn: z.boolean().optional(),
  }).strict().parse(req.body);
  Object.assign(req.user, b); await req.user.save(); res.json({ user: publicUser(req.user) });
}

// POST /api/auth/confirm-semester { action: 'CONFIRM' | 'UPDATE', semester? }
export async function confirmSemester(req, res) {
  const { action, semester } = z.object({ action: z.enum(['CONFIRM', 'UPDATE']), semester: z.number().int().min(1).max(8).optional() }).parse(req.body);
  if (action === 'UPDATE' && !semester) throw new HttpError(400, 'semester required');
  if (action === 'UPDATE') req.user.semester = semester;        // display only; roster upload is the source of truth
  req.user.semesterConfirmedAt = new Date(); await req.user.save(); res.json({ user: publicUser(req.user) });
}
export const me = (req, res) => res.json({ user: publicUser(req.user), onboarding: onboardingState(req.user) });

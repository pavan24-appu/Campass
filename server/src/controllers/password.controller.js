// Forgot / change password with a 6-digit code sent to the account's email address
import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import User from '../models/User.js';
import { env } from '../config/env.js';
import { HttpError } from '../utils/async.js';
import { hmacHex, safeEqual } from '../utils/crypto.js';
import { sendMail, mailReady } from '../services/mail.service.js';
import { enqueue } from '../utils/queue.js';
import { session } from './auth.controller.js';

const CODE_MINUTES = 10, WAIT_MS = 60 * 1000, HOUR = 60 * 60 * 1000, PER_HOUR = 5, TRIES = 5;
const email = z.string().trim().toLowerCase().email().max(120);
const hash = (userId, code) => hmacHex(env.jwtSecret, `password-reset:${userId}:${code}`);
const BAD = 'That code is wrong or has expired. Check the latest email or ask for a new code.';

// POST /api/auth/forgot-password { email } – the answer is the same whether or not the account exists
export async function forgot(req, res) {
  const b = z.object({ email }).strict().parse(req.body);
  if (!mailReady()) throw new HttpError(503, 'Password reset email is not set up yet. Ask the event admin for help.');
  const user = await User.findOne({ email: b.email }).select('+reset');
  if (user) {
    const old = user.reset || {}, now = Date.now();
    const sameHour = old.windowStart && now - old.windowStart < HOUR;
    const tooSoon = old.sentAt && now - old.sentAt < WAIT_MS;
    if (!tooSoon && !(sameHour && old.sent >= PER_HOUR)) {
      const code = String(crypto.randomInt(0, 1e6)).padStart(6, '0');
      await User.updateOne({ _id: user._id }, { $set: { reset: {
        codeHash: hash(user._id, code), expires: new Date(now + CODE_MINUTES * 60000), attempts: 0, sentAt: new Date(now),
        windowStart: sameHour ? old.windowStart : new Date(now), sent: sameHour ? old.sent + 1 : 1 } } });
      enqueue('password-reset-mail', () => sendMail({ to: user.email, subject: 'Your Campass password code',
        html: `<p>Your code to set a new Campass password is:</p><p style="font-size:28px;font-weight:700;letter-spacing:4px">${code}</p><p>It works for ${CODE_MINUTES} minutes. If you did not ask for it, ignore this email.</p>` }));
    }
  }
  res.json({ ok: true });
}

// POST /api/auth/reset-password { email, code, password }
export async function reset(req, res) {
  const b = z.object({ email, code: z.string().regex(/^\d{6}$/, 'Enter the 6-digit code'), password: z.string().min(8, 'Password needs at least 8 characters').max(72) }).strict().parse(req.body);
  // count the try before checking, so parallel guesses cannot get extra attempts
  const user = await User.findOneAndUpdate({ email: b.email, 'reset.expires': { $gt: new Date() }, 'reset.attempts': { $lt: TRIES } },
    { $inc: { 'reset.attempts': 1 } }, { new: true }).select('+reset');
  if (!user?.reset?.codeHash || !safeEqual(user.reset.codeHash, hash(user._id, b.code))) throw new HttpError(400, BAD);
  const changed = new Date(Math.floor(Date.now() / 1000) * 1000);
  // matching on the hash makes the code single-use
  const done = await User.updateOne({ _id: user._id, 'reset.codeHash': user.reset.codeHash },
    { $set: { passwordHash: await bcrypt.hash(b.password, 10), passwordChangedAt: changed, lastLoginAt: new Date() }, $unset: { 'reset.codeHash': 1, 'reset.expires': 1 } });
  if (!done.modifiedCount) throw new HttpError(400, BAD);
  res.json(session(await User.findById(user._id)));
}

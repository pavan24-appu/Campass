import crypto from 'crypto';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
export const sha256 = (s) => crypto.createHash('sha256').update(s).digest('hex');
export const inviteCode = () => crypto.randomBytes(4).toString('base64').replace(/[^A-Z0-9]/gi, '').toUpperCase().padEnd(6, 'X').slice(0, 6);
// Signed QR token: opaque JWT with ObjectIds only; never sequential numbers.
export const signQr = (p) => jwt.sign({ r: String(p.regId), e: String(p.eventId), u: String(p.userId), ...(p.teamId && { t: String(p.teamId) }) }, env.qrSecret, { algorithm: 'HS256', noTimestamp: true });   // same registration => same QR every time
export const verifyQr = (token) => jwt.verify(token, env.qrSecret, { algorithms: ['HS256'] });
export const safeEqual = (a, b) => { const x = Buffer.from(a), y = Buffer.from(b); return x.length === y.length && crypto.timingSafeEqual(x, y); };
export const hmacHex = (secret, data) => crypto.createHmac('sha256', secret).update(data).digest('hex');

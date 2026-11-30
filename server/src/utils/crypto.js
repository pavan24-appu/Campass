import crypto from 'crypto';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
export const sha256 = (s) => crypto.createHash('sha256').update(s).digest('hex');
export const inviteCode = () => crypto.randomBytes(4).toString('base64').replace(/[^A-Z0-9]/gi, '').toUpperCase().padEnd(6, 'X').slice(0, 6);
// Signed QR token: opaque JWT with ObjectIds only; never sequential numbers.
// Callers may pass an id or a loaded (populated) record, so always reduce to the id.
const idOf = (v) => String(v?._id ?? v);
export const signQr = (p) => jwt.sign({ r: idOf(p.regId), e: idOf(p.eventId), u: idOf(p.userId), ...(p.teamId && { t: idOf(p.teamId) }) }, env.qrSecret, { algorithm: 'HS256', noTimestamp: true });   // same registration => same QR every time
export const verifyQr = (token) => jwt.verify(token, env.qrSecret, { algorithms: ['HS256'] });
export const safeEqual = (a, b) => { const x = Buffer.from(a), y = Buffer.from(b); return x.length === y.length && crypto.timingSafeEqual(x, y); };
export const hmacHex = (secret, data) => crypto.createHmac('sha256', secret).update(data).digest('hex');

import jwt from 'jsonwebtoken';
import User from '../models/User.js';
import { env } from '../config/env.js';
import { HttpError, wrap } from '../utils/async.js';
export const signSession = (user) => jwt.sign({ sub: String(user._id), role: user.role }, env.jwtSecret, { expiresIn: '7d' });
export const requireAuth = wrap(async (req, _res, next) => {
  const h = req.headers.authorization || '';
  if (!h.startsWith('Bearer ')) throw new HttpError(401, 'Not signed in');
  let p; try { p = jwt.verify(h.slice(7), env.jwtSecret); } catch { throw new HttpError(401, 'Session expired'); }
  const user = await User.findById(p.sub);                    // role read from DB, not token, so demotions apply instantly
  if (!user) throw new HttpError(401, 'Account not found');
  if (user.passwordChangedAt && p.iat * 1000 < user.passwordChangedAt.getTime()) throw new HttpError(401, 'Your password was changed. Sign in again.');
  req.user = user; next();
});
// RBAC: requireRole('ADMIN','ORGANIZER'); ADMIN always passes except where explicitly excluded
export const requireRole = (...roles) => (req, _res, next) =>
  roles.includes(req.user?.role) ? next() : next(new HttpError(403, 'Insufficient role'));
// Volunteers are scanner-only: this guard is used on every money/edit route to make that explicit.
export const denyVolunteer = (req, _res, next) => req.user.role === 'VOLUNTEER' ? next(new HttpError(403, 'Volunteers cannot access this')) : next();

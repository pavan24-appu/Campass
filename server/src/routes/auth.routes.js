import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { wrap } from '../utils/async.js';
import { requireAuth } from '../middleware/auth.js';
import * as c from '../controllers/auth.controller.js';
import * as pw from '../controllers/password.controller.js';
const r = Router();
// Only failed attempts count, so many students behind one college Wi-Fi are not blocked
const attempts = rateLimit({ windowMs: 15 * 60 * 1000, limit: 50, skipSuccessfulRequests: true });
r.post('/register', attempts, wrap(c.register)); r.post('/login', attempts, wrap(c.login));
r.post('/google', attempts, wrap(c.googleSignIn));
// many students can share one college network, so these limits are generous; each account also has its own limit
const resets = rateLimit({ windowMs: 15 * 60 * 1000, limit: 60 });
r.post('/forgot-password', resets, wrap(pw.forgot)); r.post('/reset-password', resets, wrap(pw.reset));
r.get('/me', requireAuth, c.me);
r.patch('/onboarding', requireAuth, wrap(c.completeOnboarding));
r.patch('/passport', requireAuth, wrap(c.updatePassport));
r.post('/confirm-semester', requireAuth, wrap(c.confirmSemester));
export default r;

import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { wrap } from '../utils/async.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import * as c from '../controllers/payment.controller.js';
const r = Router();
r.use(requireAuth, requireRole('STUDENT', 'ORGANIZER', 'ADMIN'));          // volunteers: no financial access
const utrLimit = rateLimit({ windowMs: 15 * 60 * 1000, limit: 10, keyGenerator: (req) => String(req.user._id) });
r.post('/order', wrap(c.createOrder)); r.post('/:id/utr', utrLimit, wrap(c.utr));
r.get('/mine', wrap(c.myPayments)); r.get('/:id/receipt', wrap(c.receipt));
export default r;

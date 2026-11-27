import { Router } from 'express';
import { wrap } from '../utils/async.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import * as c from '../controllers/registration.controller.js';
const r = Router();
r.use(requireAuth, requireRole('STUDENT', 'ORGANIZER', 'ADMIN'));
r.post('/one-tap', wrap(c.oneTap)); r.get('/mine', wrap(c.mine));
r.post('/:id/undo', wrap(c.undo)); r.post('/:id/cancel', wrap(c.cancel));
export default r;

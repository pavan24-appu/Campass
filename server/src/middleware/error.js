import { ZodError } from 'zod';
export const notFound = (_req, res) => res.status(404).json({ error: 'Not found' });
export const errorHandler = (err, _req, res, _next) => {
  if (err instanceof ZodError) return res.status(400).json({ error: err.issues[0]?.message ? `${err.issues[0].path.join('.')}: ${err.issues[0].message}` : 'Invalid input', details: err.flatten().fieldErrors });
  if (err.code === 11000) return res.status(409).json({ error: err.keyPattern?.usn ? 'This USN is already registered' : err.keyPattern?.email ? 'This email is already registered' : 'Duplicate record' });
  const status = err.status || 500;
  if (status >= 500) console.error(err);
  res.status(status).json({ error: status >= 500 ? 'Server error' : err.message, ...(err.extra || {}), ...(err.missing && { missing: err.missing }), ...(err.code && typeof err.code === 'string' && { code: err.code }) });
};

import { withBackoff } from './async.js';
// Minimal in-process background queue. For multi-instance scale swap for BullMQ/Upstash without changing callers.
export function enqueue(name, fn) {
  setImmediate(async () => {
    try { await withBackoff(fn); } catch (e) { console.error(`[bg:${name}]`, e?.message || e); }
  });
}

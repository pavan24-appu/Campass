export const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
export class HttpError extends Error { constructor(status, message, extra = {}) { super(message); this.status = status; Object.assign(this, extra); } }
export const sleep = (ms) => new Promise(r => setTimeout(r, ms));
export async function withBackoff(fn, { retries = 5, base = 500 } = {}) {   // exponential backoff for Sheets 429/5xx
  for (let i = 0; ; i++) {
    try { return await fn(); } catch (e) {
      const code = e?.code || e?.response?.status;
      if (i >= retries || ![429, 500, 502, 503, 504].includes(Number(code))) throw e;
      await sleep(base * 2 ** i + Math.random() * 250);
    }
  }
}

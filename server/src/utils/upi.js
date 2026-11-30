// Builds a UPI deep link (NPCI linking format). The same string is used for the QR code.
export function upiUri({ vpa, name, paise, note, merchantCode, ref }) {
  const enc = (v) => encodeURIComponent(v).replace(/%40/g, '@');
  const q = { pa: vpa, pn: name, am: (paise / 100).toFixed(2), cu: 'INR', tn: String(note).slice(0, 50), ...(merchantCode && { mc: merchantCode, tr: ref }) };
  return 'upi://pay?' + Object.entries(q).map(([k, v]) => `${k}=${enc(v)}`).join('&');
}

// Save a table as a spreadsheet file (opens in Excel and Google Sheets)
const cell = (v) => { let s = String(v ?? ''); if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`; return `"${s.replace(/"/g, '""')}"`; };
export function saveCsv(filename, header, rows) {
  const text = '﻿' + [header, ...rows].map(r => r.map(cell).join(',')).join('\r\n');
  const url = URL.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8' })); const a = document.createElement('a'); a.href = url; a.download = filename; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}
export const matches = (q, ...values) => !q.trim() || values.join(' ').toLowerCase().includes(q.trim().toLowerCase());
// Optional: set VITE_CONTACT_EMAIL in Vercel to show a help desk link
export const CONTACT_EMAIL = import.meta.env.VITE_CONTACT_EMAIL || '';

// Finds each submitted UTR in text copied or exported from a bank statement, and checks the amount on the same line.
const MONEY = /^(\d+|\d{1,3}(,\d{2,3})+)(\.\d{1,2})?$/;
const amountsIn = (line, utr) => {
  const found = line.replace(/"(\d[\d,]*(\.\d+)?)"/g, (_, n) => ` ${n.replace(/,/g, '')} `)      // quoted CSV cell: "1,400.00"
    .split(/[\s|;]+/).flatMap(token => {
      const clean = token.replace(/^["',]+|["',]+$/g, '').replace(/^(₹|rs\.?|inr)/i, '').replace(/(cr|credit)\.?$/i, '').replace(/^\+/, '');
      // "1,400.00" on its own is one amount; anything else with commas is a row of cells
      return MONEY.test(clean) ? [clean] : token.split(',').map(c => c.replace(/^["'+]+|["']+$/g, '').replace(/^(₹|rs\.?|inr)/i, ''));
    }).filter(t => MONEY.test(t) && !t.includes(utr));
  // statements usually print money with decimals, so then ignore plain numbers such as serial numbers and dates
  const decimals = found.filter(t => t.includes('.'));
  return (decimals.length ? decimals : found).map(t => Number(t.replace(/,/g, '')));
};

export function matchStatement(text, payments) {
  const lines = String(text).split(/\r?\n/);
  return payments.map(p => {
    const found = lines.filter(l => new RegExp(`(^|\\D)${p.utr}(\\D|$)`).test(l));
    const result = !found.length ? 'MISSING' : found.some(l => !/(^|[\s,|\/])(dr|debit)([\s,|\/.]|$)/i.test(l) && amountsIn(l, p.utr).some(n => Math.round(n * 100) === p.amount)) ? 'MATCH' : 'CHECK';
    return { ...p, result };
  });
}

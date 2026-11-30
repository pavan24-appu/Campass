// Rejects numbers that are plainly made up. It cannot prove a payment happened: only the bank statement can.
export function looksFake(utr) {
  if (new Set(utr).size <= 2) return true;                                  // 000000000000, 121212121212
  if (/^(\d{1,4})\1+$/.test(utr) || /^(\d{6})\1$/.test(utr)) return true;      // repeated blocks
  if ('01234567890123456789'.includes(utr) || '98765432109876543210'.includes(utr)) return true;
  return /(\d)\1{7}/.test(utr) && new Set(utr).size <= 4;                       // long runs padded with a few digits
}

import PDFDocument from 'pdfkit';
export function receiptPdf({ payment, event, user }) {
  const doc = new PDFDocument({ size: 'A5', margin: 36 });
  doc.fontSize(20).text('Campass - Payment Receipt', { align: 'left' }).moveDown();
  doc.fontSize(11).text(`Receipt No: ${payment.receiptNo}`).text(`Date: ${new Date(payment.processedAt || payment.createdAt).toLocaleString('en-IN')}`)
    .moveDown().text(`Student: ${user.fullName}${user.usn ? ' (' + user.usn + ')' : ''}`).text(`Event: ${event.title}`).text(`Venue: ${event.venue}`)
    .moveDown().text(`Amount paid: Rs. ${(payment.amount / 100).toFixed(2)}`).text(payment.couponCode ? `Promo: ${payment.couponCode} (-Rs. ${(payment.discount / 100).toFixed(2)})` : '')
    .text(`UPI Transaction (UTR): ${payment.utr}`).text(`Paid to: ${payment.upiId}`).text(`Reference: ${payment.ref}`);
  doc.end(); return doc;
}

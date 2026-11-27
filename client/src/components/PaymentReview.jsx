import { useEffect, useState } from 'react';
import { api } from '../api';
import { useApp } from '../context/AppContext';
import { Accordion, fmt } from './Common';
// Organizer checks each UTR against the bank / UPI statement before approving.
export default function PaymentReview({ onReviewed }) {
  const { notify } = useApp(); const [list, setList] = useState([]); const [busy, setBusy] = useState('');
  const load = () => api.reviewQueue().then(r => setList(r.payments)).catch(e => notify({ text: e.message }));
  useEffect(() => { load(); const t = setInterval(load, 20000); return () => clearInterval(t); }, []);
  const act = async (p, decision) => {
    let reason;
    if (decision === 'REJECT') { reason = prompt('Reason for rejection?'); if (!reason) return; }
    else if (!confirm(`Did ₹${p.amount / 100} with UTR ${p.utr} arrive in ${p.upiId}?`)) return;
    setBusy(p._id);
    try { await api.reviewPayment(p._id, { decision, ...(reason && { reason }) }); notify({ text: decision === 'APPROVE' ? 'Payment approved' : 'Payment rejected' }); } catch (e) { notify({ text: e.message }); }
    setBusy(''); await load(); onReviewed?.();
  };
  return <Accordion title={`Payments to verify (${list.length})`} defaultOpen>
    {list.map(p => <div key={p._id} className="card" style={{ marginBottom: 10 }}>
      <div className="row between wrapflex"><b>{p.userId?.fullName} {p.userId?.usn && `(${p.userId.usn})`}</b><b>₹{p.amount / 100}</b></div>
      <div className="muted">{p.eventId?.title} · {p.userId?.phoneNumber} · {fmt(p.submittedAt)}</div>
      <div>UTR <b>{p.utr}</b> · paid to {p.upiId} · ref {p.ref}</div>
      {p.registrationId?.status === 'CANCELLED' && <div className="strip urgent">The hold had expired. Approving takes a seat again if one is free.</div>}
      <div className="row" style={{ marginTop: 8 }}><button className="btn ok sm" disabled={!!busy} onClick={() => act(p, 'APPROVE')}>Approve</button><button className="btn ghost sm" disabled={!!busy} onClick={() => act(p, 'REJECT')}>Reject</button></div></div>)}
    {!list.length && <p className="muted">Nothing waiting.</p>}</Accordion>;
}

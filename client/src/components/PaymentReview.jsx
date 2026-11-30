import { useEffect, useState } from 'react';
import { api } from '../api';
import { useApp } from '../context/AppContext';
import { Accordion, fmt } from './Common';
import { matchStatement } from '../statement';

const RESULT = { MATCH: ['Found in statement', 'ok'], CHECK: ['UTR found, check the amount', 'warn'], MISSING: ['Not in statement', 'warn'] };

// A UTR typed by a student proves nothing on its own: approve only what appears in the bank statement.
export default function PaymentReview({ onReviewed }) {
  const { notify } = useApp(); const [list, setList] = useState([]); const [busy, setBusy] = useState(''); const [statement, setStatement] = useState('');
  const load = () => api.reviewQueue().then(r => setList(r.payments)).catch(e => notify({ text: e.message }));
  useEffect(() => { load(); const t = setInterval(load, 20000); return () => clearInterval(t); }, []);
  const checked = statement.trim() ? matchStatement(statement, list) : list;
  const matched = checked.filter(p => p.result === 'MATCH');
  const act = async (p, decision) => {
    let reason;
    if (decision === 'REJECT') { reason = prompt('Reason for rejection?', p.result === 'MISSING' ? 'This UTR is not in our bank statement. Check the number.' : ''); if (!reason) return; }
    else if (!confirm(p.result === 'MATCH' ? `Approve ₹${p.amount / 100}, UTR ${p.utr}?` : `${p.result ? 'This payment did NOT match the statement you added.\n\n' : ''}Did ₹${p.amount / 100} with UTR ${p.utr} arrive in ${p.upiId}?`)) return;
    setBusy(p._id);
    try { await api.reviewPayment(p._id, { decision, ...(reason && { reason }) }); notify({ text: decision === 'APPROVE' ? 'Payment approved' : 'Payment rejected' }); } catch (e) { notify({ text: e.message }); }
    setBusy(''); await load(); onReviewed?.();
  };
  const approveMatched = async () => {
    if (!confirm(`Approve ${matched.length} payment${matched.length > 1 ? 's' : ''} found in your statement with the right amount?`)) return;
    setBusy('all'); let done = 0, error = '';
    for (const p of matched) { try { await api.reviewPayment(p._id, { decision: 'APPROVE' }); done++; } catch (e) { error = e.message; } }
    notify({ text: `Approved ${done} of ${matched.length}${error ? `. ${error}` : ''}`, ms: 6000 }); setBusy(''); await load(); onReviewed?.();
  };
  const readFile = async (file) => {
    if (!file) return;
    if (!/\.(csv|txt|tsv)$/i.test(file.name)) return notify({ text: 'Choose a CSV or text file. For PDF or Excel, copy the rows and paste them.', ms: 6000 });
    setStatement(await file.text());
  };
  return <Accordion title={`Payments to verify (${list.length})`} defaultOpen>
    {list.length > 0 && <div className="card" style={{ marginBottom: 12 }}>
      <b>Check against your bank statement</b>
      <p className="muted" style={{ fontSize: 14, margin: '4px 0 10px' }}>Download today’s statement from the bank that receives the money, then choose the CSV file or paste its rows. It stays on this device.</p>
      <input type="file" accept=".csv,.txt,.tsv" aria-label="Statement file" onChange={e => readFile(e.target.files[0])} />
      <textarea rows={4} style={{ marginTop: 8 }} aria-label="Statement rows" placeholder="Or paste statement rows here" value={statement} onChange={e => setStatement(e.target.value)} />
      {statement.trim() && <div className="row between wrapflex" style={{ marginTop: 8 }}><span>{matched.length} of {list.length} found</span>
        <span className="row"><button className="btn ghost sm" onClick={() => setStatement('')}>Clear</button><button className="btn ok sm" disabled={!matched.length || !!busy} onClick={approveMatched}>Approve {matched.length} matched</button></span></div>}
    </div>}
    {checked.map(p => <div key={p._id} className="card" style={{ marginBottom: 10 }}>
      <div className="row between wrapflex"><b>{p.userId?.fullName} {p.userId?.usn && `(${p.userId.usn})`}</b><b>₹{p.amount / 100}</b></div>
      <div className="muted">{p.eventId?.title} · {p.userId?.phoneNumber} · {fmt(p.submittedAt)}</div>
      <div>UTR <b>{p.utr}</b> · paid to {p.upiId} · ref {p.ref}</div>
      {p.result && <span className={`badge ${RESULT[p.result][1]}`}>{RESULT[p.result][0]}</span>}
      {p.registrationId?.status === 'CANCELLED' && <div className="strip urgent">The hold had expired. Approving takes a seat again if one is free.</div>}
      <div className="row" style={{ marginTop: 8 }}><button className="btn ok sm" disabled={!!busy} onClick={() => act(p, 'APPROVE')}>Approve</button><button className="btn ghost sm" disabled={!!busy} onClick={() => act(p, 'REJECT')}>Reject</button></div></div>)}
    {!list.length && <p className="muted">Nothing waiting.</p>}</Accordion>;
}

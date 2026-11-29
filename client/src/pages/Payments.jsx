import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api';
import { fmt } from '../components/Common';

const STATUS = {
  SUBMITTED: ['Being verified', 'warn', 'Your UTR was sent. The organizer is checking it.'],
  CAPTURED: ['Payment confirmed', 'ok', 'The organizer verified your payment.'],
  REJECTED: ['Not verified', 'warn', 'Open My Passes to correct it.'],
  REFUNDED: ['Refunded', '', 'This payment was refunded.'],
  NOT_PAID: ['Not paid', 'warn', ''],
};
const rupees = (paise) => `₹${(paise / 100).toLocaleString('en-IN')}`;

export default function Payments() {
  const [data, setData] = useState(null); const [error, setError] = useState('');
  const load = () => api.payments().then(r => { setData(r); setError(''); }).catch(e => setError(e.message));
  useEffect(() => { load(); const t = setInterval(load, 20000); return () => clearInterval(t); }, []);   // shows approvals without a refresh
  const get = (p) => api.download(`/payments/${p._id}/receipt`, 'receipt.pdf').catch(e => setError(e.message));
  return <main className="wrap stack" style={{ maxWidth: 720 }}><h1>My Payments</h1>
    {error && <div className="strip">{error}</div>}
    {!data && !error && <p className="muted">Loading…</p>}
    {data && <section><h2>Payment history</h2>
      {!data.payments.length && <p className="muted">You have not made any payments yet.</p>}
      {data.payments.map(p => { const [label, tone, note] = STATUS[p.status] || [p.status, '', ''];
        return <div className="card" key={p._id} style={{ marginTop: 12 }}>
          <div className="row between wrapflex"><div><b>{p.eventId?.title || 'Event'}</b><div className="muted">{rupees(p.amount)}{p.teamId?.teamName ? ` · Team ${p.teamId.teamName}` : ''}</div></div><span className={`badge ${tone}`}>{label}</span></div>
          <p style={{ margin: '8px 0' }}>{p.status === 'REJECTED' && p.rejectReason ? `${p.rejectReason}. ` : ''}{p.status === 'CAPTURED' && p.registrationId?.status === 'CONFIRMED' ? 'Your seat is confirmed. ' : ''}{p.status === 'CAPTURED' && p.registrationId?.status === 'PENDING_PAYMENT' ? 'Waiting for teammates to pay. ' : ''}{note}</p>
          <div className="muted" style={{ fontSize: 13 }}>UTR {p.utr} · Ref {p.ref} · Paid to {p.upiId}<br />Submitted {p.submittedAt ? fmt(p.submittedAt) : '—'}{p.status === 'CAPTURED' && p.processedAt ? ` · Confirmed ${fmt(p.processedAt)}` : ''}</div>
          <div className="row wrapflex" style={{ marginTop: 10 }}>
            {['CAPTURED', 'REFUNDED'].includes(p.status) && <button className="btn ghost sm" onClick={() => get(p)}>Download receipt</button>}
            {p.status === 'CAPTURED' && p.registrationId?.status === 'CONFIRMED' && <Link className="btn brand sm" style={{ textDecoration: 'none' }} to="/passes">View QR pass</Link>}
            {p.status === 'REJECTED' && <Link className="btn brand sm" style={{ textDecoration: 'none' }} to="/passes">Fix payment</Link>}
          </div></div>; })}
    </section>}
    {data?.teams?.length > 0 && <section><h2>Teams you lead</h2>
      {data.teams.map(t => <div className="card" key={t._id} style={{ marginTop: 12 }}><b>{t.teamName}</b><div className="muted">{t.event} · {t.paymentMode === 'SPLIT_PAY' ? 'Each member pays' : 'Leader pays for the team'}</div>
        {t.members.map((m, i) => <div className="row between" key={i} style={{ padding: '6px 0', borderBottom: '1px solid var(--line)' }}><span>{m.name}{m.isLeader && ' (leader)'}<span className="muted"> {m.usn}{m.amount ? ` · ${rupees(m.amount)}` : ''}</span></span><span className={`badge ${STATUS[m.status]?.[1]}`}>{m.status === 'CAPTURED' ? 'Paid' : STATUS[m.status]?.[0]}</span></div>)}</div>)}
    </section>}
  </main>;
}

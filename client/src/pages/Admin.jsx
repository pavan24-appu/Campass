import { useEffect, useState } from 'react';
import { api } from '../api';
import { useApp } from '../context/AppContext';
import { fmt } from '../components/Common';
export default function Admin() {
  const { notify } = useApp(); const [list, setList] = useState([]); 
  const load = () => api.pending().then(r => setList(r.events)); useEffect(() => { load(); }, []);
  const act = async (e, decision, extra = {}) => { try { await api.decide(e._id, { decision, ...extra }); notify({ text: decision === 'APPROVE' ? 'Approved – live now' : 'Rejected' }); load(); } catch (x) { notify({ text: x.message }); } };
  return <main className="wrap stack"><h1>Admin Approval Panel</h1>
    <section><h2>Pending events</h2>{list.map(e => <div key={e._id} className="card" style={{ marginTop: 12 }}><div className="row between wrapflex"><div><h3>{e.title}</h3><div className="muted">{e.clubName} · {e.venue} · {fmt(e.startTime)} → {fmt(e.endTime)}</div></div><span className="badge">{e.type}</span></div>
      {e.venueClashes?.length > 0 && <div className="strip urgent" style={{ margin: '12px 0' }}>⚠ <b>Venue/time clash</b> with: {e.venueClashes.map(c => `${c.title} (${fmt(c.startTime)})`).join(', ')}</div>}
      <div className="row" style={{ marginTop: 10 }}><button className="btn ok sm" onClick={() => act(e, 'APPROVE', { overrideClash: e.venueClashes?.length > 0 })}>{e.venueClashes?.length ? 'Approve anyway' : 'Approve'}</button><button className="btn ghost sm" onClick={() => { const reason = prompt('Reason for rejection?'); if (reason) act(e, 'REJECT', { reason }); }}>Reject</button></div></div>)}{!list.length && <p className="muted">Inbox zero 🎉</p>}</section></main>;
}

import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api';
import { useApp } from '../context/AppContext';
import { Accordion } from '../components/Common';
import ParticipantsList from '../components/ParticipantsList';
import PaymentReview from '../components/PaymentReview';
export default function Organizer() {
  const { notify } = useApp(); const [events, setEvents] = useState([]); const [id, setId] = useState(''); const [s, setS] = useState(null); const [msg, setMsg] = useState(''); const [urgent, setUrgent] = useState(false); const [sync, setSync] = useState(null);
  useEffect(() => { api.events().then(r => { setEvents(r.events); setId(r.events[0]?._id); }); }, []);
  const load = () => id && api.stats(id).then(setS); useEffect(() => { load(); }, [id]);
  const max = Math.max(1, ...(s?.perDay || []).map(d => d.n));
  return <main className="wrap stack"><div className="row between wrapflex"><h1>Organizer Dashboard</h1><Link to="/invitations" className="btn brand sm" style={{ textDecoration: 'none' }}>WhatsApp invitations</Link></div>
    <PaymentReview onReviewed={load} />
    <select value={id} onChange={e => setId(e.target.value)}>{events.map(e => <option key={e._id} value={e._id}>{e.title}</option>)}</select>
    {s && <><div className="grid"><div className="card"><div className="muted">Confirmed</div><h1>{s.confirmed}</h1><div className="muted">{s.availableSeats}/{s.capacity} slots free</div></div>
      <div className="card"><div className="muted">Revenue</div><h1>₹{s.revenueINR.toLocaleString('en-IN')}</h1></div>
      <div className="card"><div className="muted">Check-in</div><h1>{s.checkInPct}%</h1><div className="bar"><i style={{ width: `${s.checkInPct}%` }} /></div><div className="muted">{s.checkedIn} of {s.confirmed}</div></div></div>
      <Accordion title="Participants" defaultOpen><ParticipantsList eventId={id} title={events.find(e => e._id === id)?.title} load={api.organizerParticipants} canDownload /></Accordion>
      <Accordion title="Registrations per day" defaultOpen><div className="row" style={{ alignItems: 'flex-end', height: 120, gap: 8 }}>{s.perDay.map(d => <div key={d._id} style={{ flex: 1, textAlign: 'center' }}><div style={{ height: (d.n / max) * 90, background: 'var(--brand)', borderRadius: 6 }} /><small className="muted">{d._id.slice(-5)}</small></div>)}</div></Accordion>
      <Accordion title="Controls" defaultOpen><div className="row wrapflex"><button className={`btn ${s.registrationOpen ? 'ghost' : 'brand'}`} onClick={async () => { const r = await api.killSwitch(id, !s.registrationOpen); setS({ ...s, registrationOpen: r.registrationOpen }); }}>{s.registrationOpen ? '⏸ Close registrations (kill switch)' : '▶ Reopen registrations'}</button>
        <button className="btn ghost" onClick={async () => setSync(await api.resync(id))}>↻ Re-Sync Sheet</button><button className="btn ghost" onClick={() => api.download(`/organizer/events/${id}/export.csv`, 'attendance.csv').catch(e => notify({ text: e.message }))}>⬇ Attendance CSV</button></div>
        {sync && <p className="muted">Pushed {sync.pushed}/{sync.total} rows{sync.failed ? `, ${sync.failed} failed` : ''}. <a href={sync.sheetUrl} target="_blank" rel="noreferrer">Open sheet</a></p>}</Accordion>
      <Accordion title="Broadcast announcement"><textarea rows={3} maxLength={600} value={msg} onChange={e => setMsg(e.target.value)} placeholder="Sent by email + in-app alert to everyone registered" /><label className="row" style={{ margin: '8px 0' }}><input type="checkbox" style={{ width: 'auto' }} checked={urgent} onChange={e => setUrgent(e.target.checked)} /> Mark urgent</label>
        <button className="btn brand" disabled={msg.length < 3} onClick={async () => { await api.broadcast(id, { message: msg, urgent }); setMsg(''); notify({ text: 'Broadcast sent' }); }}>Send</button></Accordion></>}</main>;
}

import { useEffect, useRef, useState } from 'react';
import { api } from '../api';
import { useApp } from '../context/AppContext';
import { Skeleton } from '../components/Skeleton';
import { fmt } from '../components/Common';
import { saveCsv, matches } from '../utils';

const STATUS = { CONFIRMED: ['Confirmed', 'ok'], PENDING_PAYMENT: ['Payment pending', 'warn'], WAITLISTED: ['Waitlist', 'warn'] };
const SENT = { SENT: 'Sent', SENDING: 'Sending…', FAILED: 'Failed' };

export default function Registrations() {
  const { effectiveRole, notify } = useApp(); const admin = effectiveRole === 'ADMIN';
  const [events, setEvents] = useState(null); const [id, setId] = useState(''); const [data, setData] = useState(null);
  const [q, setQ] = useState(''); const [status, setStatus] = useState(''); const [busy, setBusy] = useState('');
  const current = useRef('');
  const fail = (e) => notify({ text: e.message, ms: 6000 });
  useEffect(() => { api.staffEvents().then(r => { setEvents(r.events); if (r.events[0]) setId(r.events[0]._id); }).catch(e => { setEvents([]); fail(e); }); }, []);
  // ignore a slow answer for an event that is no longer selected
  const load = (eventId) => api.participants(eventId).then(r => { if (current.current === eventId) setData(r); }).catch(fail);
  useEffect(() => { current.current = id; if (!id) return; setData(null); load(id); const t = setInterval(() => load(id), 30000); return () => clearInterval(t); }, [id]);

  const all = data?.participants || [];
  const shown = all.filter(p => (!status || p.status === status) && matches(q, p.name, p.usn, p.phone, p.team));
  const count = (s) => all.filter(p => p.status === s).length;
  const send = async (p) => { setBusy(p._id); try { await api.sendWhatsApp(p._id); notify({ text: `Sent to ${p.name}` }); } catch (e) { fail(e); } await load(id); setBusy(''); };
  const download = () => saveCsv(`${data.event?.title || 'event'}-registrations.csv`, ['Name', 'USN', 'Phone', 'College', 'Branch', 'Semester', 'Team', 'Status', 'Checked in', 'Registered at'],
    shown.map(p => [p.name, p.usn, p.phone, p.college, p.branch, p.semester, p.team, STATUS[p.status]?.[0], p.checkedIn ? 'Yes' : 'No', fmt(p.registeredAt)]));

  return <main className="wrap stack"><h1>Event Registrations</h1>
    {!events && <p className="muted">Loading…</p>}
    {events && !events.length && <p className="muted">No events yet.</p>}
    {events?.length > 0 && <>
      <select aria-label="Event" value={id} onChange={e => { setId(e.target.value); setQ(''); setStatus(''); }}>{events.map(e => <option key={e._id} value={e._id}>{e.title} – {fmt(e.startTime)} ({e.counts?.CONFIRMED || 0} confirmed)</option>)}</select>
      <div className="row wrapflex"><input className="grow" style={{ minWidth: 200 }} placeholder="Search name, USN, phone or team" value={q} onChange={e => setQ(e.target.value)} />
        <select aria-label="Status" style={{ width: 'auto' }} value={status} onChange={e => setStatus(e.target.value)}><option value="">All ({all.length})</option>{Object.entries(STATUS).map(([k, [l]]) => <option key={k} value={k}>{l} ({count(k)})</option>)}</select>
        {admin && <button className="btn ghost sm" disabled={!shown.length} onClick={download}>Download CSV</button>}</div>
      {!data && <><Skeleton h={64} /><Skeleton h={64} /><Skeleton h={64} /></>}
      {data && !shown.length && <p className="muted">{all.length ? 'No one matches.' : 'No one has registered for this event yet.'}</p>}
      {admin && data?.autoWhatsApp === false && <p className="muted" style={{ fontSize: 13 }}>Automatic WhatsApp sending is not set up. Use “Open WhatsApp” to send a pass from your own WhatsApp.</p>}
      {shown.map((p, i) => <div key={p._id} className="card">
        <div className="row between wrapflex"><div><b>{i + 1}. {p.name}</b><div className="muted">{[p.usn, p.college, p.branch, p.semester && `Sem ${p.semester}`, p.team && `Team ${p.team}`].filter(Boolean).join(' · ')}</div>
          <div>{p.phone ? <a href={`tel:+91${p.phone}`}>{p.phone}</a> : <span className="muted">No phone</span>}</div></div>
          <div className="row"><span className={`badge ${STATUS[p.status]?.[1]}`}>{STATUS[p.status]?.[0]}</span>{p.checkedIn && <span className="badge ok">Checked in</span>}</div></div>
        {admin && p.status === 'CONFIRMED' && <div className="row wrapflex" style={{ marginTop: 10 }}>
          {data.autoWhatsApp && <button className="btn sm" disabled={busy === p._id || !p.whatsapp?.optIn} onClick={() => send(p)}>{p.whatsapp?.status === 'SENT' ? 'Send again' : 'Send pass'}</button>}
          {p.waUrl && <a className="btn ghost sm" style={{ textDecoration: 'none' }} href={p.waUrl} target="_blank" rel="noreferrer">Open WhatsApp</a>}
          <span className="muted" style={{ fontSize: 13 }}>{!p.whatsapp?.optIn ? 'Has not agreed to automatic WhatsApp messages' : p.whatsapp.status ? `WhatsApp: ${SENT[p.whatsapp.status]}${p.whatsapp.error ? ` – ${p.whatsapp.error}` : ''}` : 'WhatsApp: not sent'}</span></div>}
      </div>)}
    </>}
  </main>;
}

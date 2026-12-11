import { useEffect, useState } from 'react';
import { useApp } from '../context/AppContext';
import { fmt } from './Common';
import { Skeleton } from './Skeleton';
import { saveCsv, matches } from '../utils';

const STATUS = { CONFIRMED: ['Confirmed', 'ok'], PENDING_PAYMENT: ['Payment pending', 'warn'], WAITLISTED: ['Waitlist', 'warn'] };

// Who has registered for one event: name, USN, phone, team and status. `load` returns { participants }.
export default function ParticipantsList({ eventId, title, load, canDownload }) {
  const { notify } = useApp(); const [data, setData] = useState(null); const [q, setQ] = useState(''); const [status, setStatus] = useState('');
  useEffect(() => {
    if (!eventId) return; let live = true; setData(null); setQ(''); setStatus('');
    const run = () => load(eventId).then(r => live && setData(r.participants)).catch(e => live && notify({ text: e.message, ms: 6000 }));
    run(); const t = setInterval(run, 30000); return () => { live = false; clearInterval(t); };
  }, [eventId]);
  if (!eventId) return <p className="muted">Choose an event.</p>;
  const all = data || []; const shown = all.filter(p => (!status || p.status === status) && matches(q, p.name, p.usn, p.phone, p.team));
  const count = (s) => all.filter(p => p.status === s).length;
  const download = () => saveCsv(`${title || 'event'}-participants.csv`, ['Name', 'USN', 'Phone', 'College', 'Branch', 'Semester', 'Team', 'Status', 'Checked in', 'Registered at'],
    shown.map(p => [p.name, p.usn, p.phone, p.college, p.branch, p.semester, p.team, STATUS[p.status]?.[0], p.checkedIn ? 'Yes' : 'No', fmt(p.registeredAt)]));
  return <div style={{ display: 'grid', gap: 10 }}>
    <div className="row wrapflex"><input className="grow" style={{ minWidth: 180 }} aria-label="Search participants" placeholder="Search name, USN, phone or team" value={q} onChange={e => setQ(e.target.value)} />
      <select aria-label="Status" style={{ width: 'auto' }} value={status} onChange={e => setStatus(e.target.value)}><option value="">All ({all.length})</option>{Object.entries(STATUS).map(([k, [l]]) => <option key={k} value={k}>{l} ({count(k)})</option>)}</select>
      {canDownload && <button className="btn ghost sm" disabled={!shown.length} onClick={download}>Download CSV</button>}</div>
    {!data && <><Skeleton h={64} /><Skeleton h={64} /><Skeleton h={64} /></>}
    {data && !shown.length && <p className="muted">{all.length ? 'No one matches.' : 'No one has registered yet.'}</p>}
    {shown.map((p, i) => <div key={p._id} className="card"><div className="row between wrapflex"><div><b>{i + 1}. {p.name}</b>
      <div className="muted">{[p.usn, p.branch, p.semester && `Sem ${p.semester}`, p.team && `Team ${p.team}`].filter(Boolean).join(' · ')}</div>
      <div>{p.phone ? <a href={`tel:+91${p.phone}`}>{p.phone}</a> : <span className="muted">No phone</span>}</div></div>
      <div className="row"><span className={`badge ${STATUS[p.status]?.[1]}`}>{STATUS[p.status]?.[0]}</span>{p.checkedIn && <span className="badge ok">Checked in</span>}</div></div></div>)}
  </div>;
}

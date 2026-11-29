import { useEffect, useState } from 'react';
import { api } from '../api';
import { useApp } from '../context/AppContext';
import { fmt, price } from '../components/Common';
import EventForm from '../components/EventForm';

const STATUS = { APPROVED: ['Live', 'ok'], DRAFT: ['Draft', 'warn'], PENDING_APPROVAL: ['Waiting', 'warn'], REJECTED: ['Rejected', 'warn'] };

// Runs an action; on a venue clash, asks the admin whether to go ahead anyway
async function withClashCheck(action) {
  try { await action({}); return true; } catch (x) {
    if (x.body?.code !== 'CLASH') throw x;
    if (!window.confirm(`${x.message}\n\nPublish anyway?`)) return false;
    await action({ overrideClash: true }); return true;
  }
}

function Events() {
  const { notify } = useApp(); const [events, setEvents] = useState(null); const [editing, setEditing] = useState(null); const [busy, setBusy] = useState(false);
  const load = () => api.adminEvents().then(r => setEvents(r.events)).catch(x => { setEvents([]); notify({ text: x.message }); });
  useEffect(() => { load(); }, []);
  const run = async (fn, done) => { setBusy(true); try { if (await fn() !== false) { notify({ text: done }); await load(); return true; } } catch (x) { notify({ text: x.message, ms: 6000 }); } finally { setBusy(false); } return false; };

  if (editing) {
    const ev = editing === 'new' ? null : editing;
    return <EventForm event={ev} busy={busy} onCancel={() => setEditing(null)} onSave={async (body) => {
      const ok = await run(() => withClashCheck(extra => (ev ? api.updateEvent(ev._id, { ...body, ...extra }) : api.createEvent({ ...body, ...extra }))), body.publish ? 'Published – students can see it now' : 'Saved');
      if (ok) { setEditing(null); window.scrollTo(0, 0); }
    }} />;
  }
  return <section className="stack" style={{ padding: 0 }}>
    <div><button className="btn brand" onClick={() => setEditing('new')}>+ Create event</button></div>
    {!events && <p className="muted">Loading events…</p>}
    {events && !events.length && <p className="muted">No events yet. Create your first one.</p>}
    {events?.map(e => { const [label, tone] = STATUS[e.approvalStatus] || [e.approvalStatus, '']; const over = new Date(e.endTime) < new Date(); const live = e.approvalStatus === 'APPROVED';
      return <div key={e._id} className="card">
        <div className="row between wrapflex"><div><h3>{e.title}</h3><div className="muted">{[e.clubName, e.venue, fmt(e.startTime), price(e.fee)].filter(Boolean).join(' · ')}</div>
          <div className="muted">{e.availableSeats}/{e.capacity} free · {e.registrations} registration{e.registrations === 1 ? '' : 's'}</div></div>
          <div className="row"><span className="badge">{e.type}</span><span className={`badge ${tone}`}>{over ? 'Ended' : label}</span></div></div>
        <div className="row wrapflex" style={{ marginTop: 10 }}>
          <button className="btn sm" disabled={busy} onClick={() => setEditing(e)}>Edit</button>
          <button className="btn ghost sm" disabled={busy} onClick={() => {
            if (live && e.registrations && !window.confirm('Students have registered. Hiding removes the event from the feed. Continue?')) return;
            run(() => withClashCheck(extra => api.publishEvent(e._id, { publish: !live, ...extra })), live ? 'Hidden from students' : 'Published');
          }}>{live ? 'Hide' : 'Publish'}</button>
          {!e.registrations && <button className="btn ghost sm" disabled={busy} onClick={() => { if (window.confirm(`Delete "${e.title}" permanently?`)) run(() => api.deleteEvent(e._id), 'Deleted'); }}>Delete</button>}
        </div>
      </div>; })}
  </section>;
}

function People() {
  const { user, notify } = useApp(); const [email, setEmail] = useState(''); const [role, setRole] = useState('VOLUNTEER');
  const save = async (ev) => { ev.preventDefault();
    if (email.trim().toLowerCase() === user.email?.toLowerCase()) return notify({ text: 'You cannot change your own role here' });
    if (role === 'ADMIN' && !window.confirm(`Give ${email} full admin access?`)) return;
    try { await api.setRole({ email: email.trim(), role }); notify({ text: `${email} is now ${role.toLowerCase()}` }); setEmail(''); } catch (x) { notify({ text: x.message }); } };
  return <form className="card" onSubmit={save}>
    <p className="muted">The person must create an account first.</p>
    <div className="field"><label>Email</label><input type="email" required value={email} onChange={e => setEmail(e.target.value)} /></div>
    <div className="field"><label>Role</label><select value={role} onChange={e => setRole(e.target.value)}><option value="VOLUNTEER">Volunteer – scans passes</option><option value="ORGANIZER">Organizer – dashboard, scanner, payment approval</option><option value="ADMIN">Admin – everything</option><option value="STUDENT">Student – remove staff access</option></select></div>
    <button className="btn brand">Save role</button></form>;
}

function Announce() {
  const { notify } = useApp(); const [message, setMessage] = useState(''); const [urgent, setUrgent] = useState(false);
  const send = async () => { try { await api.announce({ message, urgent }); setMessage(''); setUrgent(false); notify({ text: 'Announcement posted' }); } catch (x) { notify({ text: x.message }); } };
  return <div className="card"><div className="field"><label>Message to all students (shown in the app)</label><textarea rows={4} maxLength={600} value={message} onChange={e => setMessage(e.target.value)} /></div>
    <label className="row" style={{ marginBottom: 10 }}><input type="checkbox" style={{ width: 'auto' }} checked={urgent} onChange={e => setUrgent(e.target.checked)} /> Mark urgent</label>
    <button className="btn brand" disabled={message.trim().length < 3} onClick={send}>Post</button></div>;
}

const TABS = { Events, People, Announce };
export default function Admin() {
  const [tab, setTab] = useState('Events'); const Tab = TABS[tab];
  return <main className="wrap stack"><h1>Admin Panel</h1>
    <div><div className="tabs">{Object.keys(TABS).map(t => <button key={t} className={t === tab ? 'on' : ''} onClick={() => setTab(t)}>{t}</button>)}</div><Tab /></div></main>;
}

import { useEffect, useRef, useState } from 'react';
import { api } from '../api';
import { useApp } from '../context/AppContext';
import { fmt } from '../components/Common';
import { matches } from '../utils';
import { GREETINGS, inviteMessage, whatsappLink } from '../invite';

const read = (k, d) => { try { return localStorage.getItem(k) ?? d; } catch { return d; } };
const keep = (k, v) => { try { localStorage.setItem(k, v); } catch { /* storage can be switched off */ } };

export default function Invitations() {
  const { user, notify } = useApp();
  const [events, setEvents] = useState(null); const [id, setId] = useState(''); const [data, setData] = useState(null); const [q, setQ] = useState('');
  const [greeting, setGreeting] = useState(() => read('campass_greeting', GREETINGS[0][1]));
  const defaultSender = [user.fullName, user.phoneNumber].filter(Boolean).join(', ');
  const [sender, setSender] = useState(defaultSender);
  const current = useRef('');
  const fail = (e) => notify({ text: e.message, ms: 6000 });
  useEffect(() => { api.inviteEvents().then(r => { setEvents(r.events); if (r.events[0]) setId(r.events[0]._id); }).catch(e => { setEvents([]); fail(e); }); }, []);
  const load = (eventId) => api.inviteList(eventId).then(r => { if (current.current === eventId) setData(r); }).catch(e => { if (current.current === eventId) setData({ recipients: [] }); fail(e); });
  useEffect(() => { current.current = id; if (!id) return; setData(null); load(id); }, [id]);
  const write = (v) => { setGreeting(v); keep('campass_greeting', v); };

  const all = data?.recipients || [];
  const link = (p) => whatsappLink(p.phone, inviteMessage({ greeting, person: p, event: data.event, sender: sender.trim() }));
  const waiting = all.filter(p => !p.invite && /^[6-9]\d{9}$/.test(p.phone || ''));
  const shown = all.filter(p => matches(q, p.name, p.usn, p.phone, p.team));
  const mark = async (p) => {
    try { const r = await api.inviteOpened(p._id); setData(d => d && { ...d, recipients: d.recipients.map(x => (x._id === p._id ? { ...x, invite: r.invite } : x)) }); } catch (e) { fail(e); }
  };
  // wait a moment so the chat opens with this person's link before the list moves on
  const opened = (p) => setTimeout(() => mark(p), 400);

  return <main className="wrap stack" style={{ maxWidth: 720 }}><h1>WhatsApp Invitations</h1>
    <p className="muted" style={{ margin: 0 }}>Each message opens in the WhatsApp signed in on this device, so it goes from your own number. Check it, then press send in WhatsApp.</p>
    {!events && <p className="muted">Loading…</p>}
    {events && !events.length && <p className="muted">No upcoming published events. Publish an event to invite people.</p>}
    {events?.length > 0 && <>
      <div className="card">
        <div className="field"><label htmlFor="invite-event">Event</label><select id="invite-event" value={id} onChange={e => { setId(e.target.value); setQ(''); }}>{events.map(e => <option key={e._id} value={e._id}>{e.title} – {fmt(e.startTime)}</option>)}</select></div>
        <div className="field"><label>Greeting</label><div className="chips scroller">{GREETINGS.map(([label, text]) => <button key={label} className={`chip ${greeting === text ? 'on' : ''}`} aria-pressed={greeting === text} onClick={() => write(text)}>{label}</button>)}</div></div>
        <div className="field"><label htmlFor="invite-text">Your words (edit freely)</label><textarea id="invite-text" rows={4} maxLength={600} value={greeting} onChange={e => write(e.target.value)} />
          <span className="muted" style={{ fontSize: 13 }}>{'{name}, {event}, {date} and {venue} are filled in for each person.'}</span></div>
        <div className="field" style={{ marginBottom: 0 }}><label htmlFor="invite-sender">Sign as</label><input id="invite-sender" maxLength={100} value={sender} onChange={e => setSender(e.target.value)} />
          <span className="muted" style={{ fontSize: 13 }}>Changing this text does not change which number sends the message.</span></div>
      </div>
      {!data && <p className="muted">Loading participants…</p>}
      {data && !all.length && <p className="muted">No confirmed participants for this event yet.</p>}
      {all.length > 0 && <>
        <div className="card"><h3>Preview for {all[0].name}</h3><p className="preview">{inviteMessage({ greeting, person: { ...all[0], passUrl: '(personal pass link)' }, event: data.event, sender: sender.trim() })}</p></div>
        <div className="row between wrapflex"><b>{all.filter(p => p.invite).length} of {all.length} opened</b>
          {waiting.length ? <a className="btn ok" style={{ textDecoration: 'none' }} href={link(waiting[0])} target="_blank" rel="noreferrer" onClick={() => opened(waiting[0])}>Invite next: {waiting[0].name}</a> : <span className="muted">No one is waiting</span>}</div>
        <input aria-label="Search participants" placeholder="Search name, USN, phone or team" value={q} onChange={e => setQ(e.target.value)} />
        {!shown.length && <p className="muted">No one matches.</p>}
        {shown.map(p => <div key={p._id} className="card row between wrapflex"><div><b>{p.name}</b><div className="muted">{[p.usn, p.team && `Team ${p.team}`, p.phone || 'No phone'].filter(Boolean).join(' · ')}</div>
          {p.invite && <div className="muted" style={{ fontSize: 13 }}>Opened by {p.invite.byName || 'staff'}, {fmt(p.invite.at)}</div>}</div>
          {link(p) ? <a className={`btn sm ${p.invite ? 'ghost' : ''}`} style={{ textDecoration: 'none' }} href={link(p)} target="_blank" rel="noreferrer" onClick={() => opened(p)}>{p.invite ? 'Invite again' : 'Invite on WhatsApp'}</a> : <span className="badge warn">No valid number</span>}</div>)}
      </>}
    </>}
  </main>;
}

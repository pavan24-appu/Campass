import { useEffect, useState } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { api } from '../api';
import { useApp } from '../context/AppContext';
import { fmt } from '../components/Common';
export function Announcements() { const { effectiveRole } = useApp(); const [a, setA] = useState([]); useEffect(() => { api.announcements().then(r => setA(r.announcements)); }, []);
  return <main className="wrap stack" style={{ maxWidth: 680 }}><div className="row between wrapflex"><h1>Announcements</h1>{effectiveRole === 'ADMIN' && <Link to="/admin?tab=Notices" className="btn brand sm" style={{ textDecoration: 'none' }}>Manage notifications</Link>}</div>{!a.length && <p className="muted">No announcements yet.</p>}{a.map(x => <div key={x._id} className="card" style={x.urgent ? { borderColor: 'var(--bad)' } : null}>{x.urgent && <span className="badge warn">Urgent</span>}<p>{x.message}</p><span className="muted" style={{ fontSize: 13 }}>{fmt(x.createdAt)}</span></div>)}</main>; }
export function Calendar() { const [e, setE] = useState([]); useEffect(() => { api.events().then(r => setE([...r.events].sort((a, b) => new Date(a.startTime) - new Date(b.startTime)))); }, []);
  const days = e.reduce((m, x) => { const k = new Date(x.startTime).toDateString(); (m[k] ||= []).push(x); return m; }, {});
  return <main className="wrap stack"><h1>Campus Calendar</h1>{Object.entries(days).map(([d, evs]) => <section key={d}><h3>{d}</h3>{evs.map(x => <Link key={x._id} to={`/events/${x._id}`} className="card row between" style={{ textDecoration: 'none', marginTop: 8 }}><span><b>{x.title}</b><div className="muted">{x.venue}</div></span><span className="badge">{x.type}</span></Link>)}</section>)}</main>; }
export function MyTeams() { const [r, setR] = useState([]); useEffect(() => { api.myRegs().then(x => setR(x.registrations.filter(y => y.teamId))); }, []);
  return <main className="wrap stack"><h1>My Teams</h1><div className="grid">{r.map(x => <div key={x._id} className="card"><h3>{x.teamId.teamName}</h3><div className="muted">{x.eventId.title}</div>{x.roster?.map(m => <div key={m.usn} style={{ padding: '4px 0' }}>{m.name}</div>)}</div>)}{!r.length && <p className="muted">You haven't joined a team yet.</p>}</div></main>; }
// /join/:code – WhatsApp deep link lands on the single confirmation card
export function JoinInvite() { const { code } = useParams(); const nav = useNavigate(); const { user, notify } = useApp(); const [c, setC] = useState(null);
  useEffect(() => { if (!user) { sessionStorage.setItem('campass_after_login', `/join/${code}`); nav('/login'); return; } api.invite(code).then(setC).catch(() => setC(false)); }, [code, user]);
  if (c === false) return <main className="wrap stack"><h2>This invite link isn't valid.</h2></main>; if (!c) return <main className="wrap stack">Loading…</main>;
  return <main className="wrap stack" style={{ maxWidth: 480 }}><div className="card"><span className="badge brand">Team invite</span><h1 style={{ margin: '8px 0' }}>{c.team.teamName}</h1><p className="muted">{c.event.title} · led by {c.team.leader} · {c.team.size}/{c.team.maxSize} members</p>
    <p>You'll join as <b>{user.fullName}</b> ({user.usn}). Your verified passport is attached automatically.</p><button className="btn brand" style={{ width: '100%' }} disabled={c.team.locked} onClick={async () => { try { await api.joinTeam(code); notify({ text: 'You joined the team!' }); nav('/my-teams'); } catch (e) { notify({ text: e.message }); } }}>Join team</button></div></main>; }

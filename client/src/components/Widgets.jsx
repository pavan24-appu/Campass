import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api';
import { useApp } from '../context/AppContext';
import { Accordion, Countdown, Modal, fmt, price, useCountdown } from './Common';
import TypeBadge from './TypeBadge';
import { CardMenu } from './EventCard';
import { useCheckout } from '../hooks/useCheckout';

export function UtilityStrip({ regs, announcements }) {
  const [open, setOpen] = useState(true);
  const next = regs.filter(r => r.status === 'CONFIRMED' && new Date(r.eventId.startTime) - Date.now() < 864e5 && new Date(r.eventId.endTime) > Date.now()).sort((a, b) => new Date(a.eventId.startTime) - new Date(b.eventId.startTime))[0];
  const urgent = announcements.filter(a => a.urgent);
  return <div style={{ display: 'grid', gap: 10 }}>
    {next && <div className="strip row between wrapflex"><div><b>Next pass:</b> {next.eventId.title}<div className="muted" style={{ fontSize: 13 }}>{fmt(next.eventId.startTime)} · {next.eventId.venue}</div></div><Link className="btn brand sm" to={`/passes?open=${next._id}`} style={{ textDecoration: 'none' }}>Open QR Pass</Link></div>}
    {urgent.length > 0 && <div className="strip urgent"><button className="row between" style={{ width: '100%', background: 'none', border: 0, color: 'inherit', padding: 0 }} onClick={() => setOpen(!open)}><b>{urgent.length} urgent update{urgent.length > 1 ? 's' : ''}</b><span>{open ? '−' : '+'}</span></button>{open && urgent.map(a => <p key={a._id} style={{ margin: '6px 0 0' }}>{a.message}</p>)}</div>}</div>;
}
export function Hero({ flagship, filters, setFilters, q, setQ }) {
  const Toggle = ({ k, label }) => <button className={`chip ${filters[k] ? 'on' : ''}`} onClick={() => setFilters({ ...filters, [k]: !filters[k] })}>{label}</button>;
  return <section>
    {flagship && <div className="hero"><span className="hero-note">Featured event</span><h1><Link to={`/events/${flagship._id}`}>{flagship.title}</Link></h1><EventClock event={flagship} /></div>}
    <input type="search" placeholder="Search events, clubs, venues" value={q} onChange={e => setQ(e.target.value)} className="search" aria-label="Search events" />
    <div className="chips scroller" style={{ marginTop: 14 }}><Toggle k="free" label="Free only" /><Toggle k="open" label="Open seats only" />
      <span style={{ flex: 1 }} />{['ALL', 'SOLO', 'TEAM', 'HACKATHON'].map(t => <button key={t} className={`chip ${filters.type === t ? 'on' : ''}`} onClick={() => setFilters({ ...filters, type: t })}>{t === 'ALL' ? 'All' : t[0] + t.slice(1).toLowerCase()}</button>)}</div></section>;
}
// Countdown before the start; a plain "live" line once the event has begun
function EventClock({ event }) {
  const { ms } = useCountdown(event.startTime);
  if (ms) return <Countdown to={event.startTime} />;
  return <p className="live">{new Date(event.endTime) > new Date() ? <><i />Live now at {event.venue}, until {fmt(event.endTime)}</> : <>Ended {fmt(event.endTime)}</>}</p>;
}
const PHASES = [['REGISTRATION_OPEN', 'Registration Open'], ['SHORTLISTING', 'Shortlisting'], ['LIVE', 'Live']];
export function HackathonArena({ events }) {
  if (!events.length) return null;
  return <section className="arena"><div className="row between"><div><h2>Hackathons</h2></div><Link to="/hackathons" className="btn ghost sm" style={{ textDecoration: 'none' }}>See all</Link></div>
    <div className="hscroll" style={{ marginTop: 16 }}>{events.map(e => <div className="card" key={e._id}><div className="row between"><span className="row" style={{ gap: 6 }}><TypeBadge type="HACKATHON" /><span className="badge">{PHASES.find(p => p[0] === e.hackathon?.phase)?.[1]}</span></span><CardMenu event={e} /></div>
      <h3 style={{ margin: '10px 0' }}><Link to={`/events/${e._id}`} style={{ textDecoration: 'none' }}>{e.title}</Link></h3>
      <div style={{ fontSize: 28, fontWeight: 700 }}>₹{(e.hackathon?.prizePool || 0).toLocaleString('en-IN')}<span className="muted" style={{ fontSize: 13 }}> prize pool</span></div>
      <div className="muted">Teams of {e.minTeamSize}–{e.maxTeamSize} · {e.availableSeats} team slots left</div>
      <div className="chips" style={{ margin: '10px 0' }}>{e.hackathon?.tracks.map(t => <span key={t} className="badge">{t}</span>)}</div>
      <div className="muted" style={{ marginBottom: 12 }}>Starts in <b><Countdown to={e.startTime} compact /></b></div>
      <div className="sticky-cta"><Link to={`/events/${e._id}`} className="btn" style={{ textDecoration: 'none', display: 'block', textAlign: 'center' }}>View & register</Link></div></div>)}</div></section>;
}
// ---- Team competitions: tabbed widget, remaining TEAM SLOTS, embedded 3-tab Team Builder ----
export function TeamCompetitions({ events }) {
  const [sel, setSel] = useState(null);
  return <section><div className="row between wrapflex"><h2>Team Competitions</h2><span className="muted">esports · robotics · dance · debate</span></div>
    <div className="hscroll" style={{ marginTop: 12 }}>{events.map(e => <div className="card" key={e._id}><div className="row between"><span className="row" style={{ gap: 6 }}><TypeBadge type="TEAM" /><span className="badge">{e.clubName}</span></span><CardMenu event={e} /></div>
      <h3 style={{ margin: '8px 0 2px' }}>{e.title}</h3><div className="muted" style={{ fontSize: 14 }}>{fmt(e.startTime)} · {e.venue}</div>
      <div className="row between" style={{ margin: '12px 0' }}><b style={{ fontSize: 20 }}>{price(e.fee)}<span className="muted" style={{ fontSize: 12 }}>{e.fee ? ' /team' : ''}</span></b><span className={`badge ${e.availableSeats ? 'ok' : 'warn'}`}>{e.availableSeats} team slots left</span></div>
      <div className="muted" style={{ marginBottom: 10 }}>{e.minTeamSize}–{e.maxTeamSize} members</div>
      <div className="sticky-cta"><button className="btn brand" style={{ width: '100%' }} disabled={!e.availableSeats} onClick={() => setSel(e)}>Register team</button></div></div>)}</div>
    {sel && <TeamBuilder event={sel} onClose={() => setSel(null)} />}</section>;
}
export function TeamBuilder({ event, onClose, initialTab = 0, initialCode = '' }) {
  const { user, notify } = useApp(); const [tab, setTab] = useState(initialTab); const [name, setName] = useState(''); const [team, setTeam] = useState(null); const [joinUrl, setJoinUrl] = useState('');
  const [code, setCode] = useState(initialCode); const [card, setCard] = useState(null); const [pool, setPool] = useState([]); const [mode, setMode] = useState(event.paymentModes?.[0] || 'LEADER_PAY');
  const pay = useCheckout();
  // Reopening the builder shows your existing team; the member count refreshes every 5 seconds
  useEffect(() => {
    const load = () => api.myTeam(event._id).then(r => { if (r.team) { setTeam(r.team); setJoinUrl(r.joinUrl); setName(r.team.teamName); } }).catch(() => {});
    load(); const t = setInterval(load, 5000); return () => clearInterval(t);
  }, [event._id]);
  useEffect(() => { if (tab === 2) api.pool(event._id).then(r => setPool(r.pool)); }, [tab, event._id]);
  useEffect(() => { if (code.length === 6) api.invite(code).then(setCard).catch(() => setCard(null)); else setCard(null); }, [code]);
  const create = async () => { try { const r = await api.createTeam({ eventId: event._id, teamName: name, paymentMode: mode }); setTeam(r.team); setJoinUrl(r.joinUrl); } catch (e) { notify({ text: e.message }); } };
  const join = async () => { try { await api.joinTeam(code); notify({ text: 'Joined! Your passport was attached.' }); onClose(); } catch (e) { notify({ text: e.message }); } };
  const checkout = async () => { try { const r = await api.teamCheckout(team._id); if (r.confirmed) { notify({ text: 'Team confirmed' }); onClose(); } else { onClose(); pay.start(r.registrationId); } } catch (e) { notify({ text: e.message }); } };
  const size = team?.members?.length || 1; const wa = `https://wa.me/?text=${encodeURIComponent(`Join my team "${name}" for ${event.title}: ${joinUrl}`)}`;
  return <Modal title={`${event.title} – Team Builder`} onClose={onClose}>
    <div className="tabs">{['Create Team', 'Join Team', 'Find a Teammate'].map((t, i) => <button key={t} className={tab === i ? 'on' : ''} onClick={() => setTab(i)}>{t}</button>)}</div>
    {tab === 0 && (!team ? <>
      <div className="field"><label>Team name</label><input value={name} onChange={e => setName(e.target.value)} /></div>
      <p className="muted" style={{ fontSize: 14 }}>You ({user.fullName}) will be the Team Leader.</p>
      {event.paymentModes?.length > 1 && <div className="chips" style={{ marginBottom: 12 }}>{event.paymentModes.map(m => <button key={m} className={`chip ${mode === m ? 'on' : ''}`} onClick={() => setMode(m)}>{m === 'LEADER_PAY' ? 'Leader pays all' : 'Split payment'}</button>)}</div>}
      {user.savedSquads?.length > 0 && <Accordion title="Load from Saved Squads">{user.savedSquads.map(s => <div key={s._id} className="row between" style={{ padding: '6px 0' }}><span>{s.name} · {s.members.length}</span><button className="btn ghost sm" onClick={() => notify({ text: `Invites queued for ${s.members.map(m => m.name).join(', ')}` })}>Invite all</button></div>)}</Accordion>}
      <button className="btn brand" style={{ width: '100%', marginTop: 12 }} disabled={name.length < 2} onClick={create}>Create team</button></>
      : <><div className="card" style={{ textAlign: 'center' }}><div className="muted">Invite code</div><div style={{ font: '700 36px var(--font)', letterSpacing: 6 }}>{team.inviteCode}</div><div className="muted">{size}/{event.maxTeamSize} members · min {event.minTeamSize}</div></div>
        <div className="row" style={{ marginTop: 12 }}><a className="btn ok grow" style={{ textAlign: 'center', textDecoration: 'none' }} href={wa} target="_blank" rel="noreferrer">Share on WhatsApp</a><button className="btn ghost" onClick={() => { navigator.clipboard?.writeText(joinUrl); notify({ text: 'Link copied' }); }}>Copy</button></div>
        {team.lockStatus === 'LOCKED' ? <p><b>Team confirmed ✓</b></p> : team.lockStatus === 'CHECKOUT' ? <p className="muted">Payment in progress. Open My Passes to pay or check the status.</p>
          : team.leaderId && team.leaderId !== user._id ? <p className="muted">Waiting for your team leader to lock in.</p>
          : <button className="btn brand" style={{ width: '100%', marginTop: 12 }} disabled={size < event.minTeamSize} onClick={checkout}>{size < event.minTeamSize ? `Need ${event.minTeamSize - size} more to lock in` : event.fee ? 'Lock in & pay' : 'Lock in'}</button>}</>)}
    {tab === 1 && <><div className="field"><label>6-character code</label><input value={code} maxLength={6} onChange={e => setCode(e.target.value.toUpperCase())} style={{ letterSpacing: 4, textTransform: 'uppercase' }} /></div>
      {card && <div className="card"><h3>{card.team.teamName}</h3><div className="muted">Led by {card.team.leader} · {card.team.size}/{card.team.maxSize} members</div><p>You'll join as <b>{user.fullName}</b> ({user.usn || 'external'}) – passport attached automatically.</p><button className="btn brand" style={{ width: '100%' }} disabled={card.team.locked} onClick={join}>Join this team</button></div>}</>}
    {tab === 2 && <><p className="muted">Solo students who opted in. Invite them to complete your squad.</p>{pool.map(p => <div key={p._id} className="row between card" style={{ marginBottom: 8 }}><div><b>{p.fullName}</b><div className="chips" style={{ marginTop: 4 }}>{p.skills.map(s => <span className="badge" key={s}>{s}</span>)}</div></div><button className="btn ghost sm" onClick={() => notify({ text: `Invite sent to ${p.fullName}` })}>Invite</button></div>)}
      <label className="row" style={{ marginTop: 10 }}><input type="checkbox" style={{ width: 'auto' }} defaultChecked={user.lookingForTeam} onChange={e => api.passport({ lookingForTeam: e.target.checked })} /> List me in the pool</label></>}
  </Modal>;
}
export function SemesterBanner() {
  const { user, setUser } = useApp(); const [gone, setGone] = useState(false);
  const stale = !user?.semesterConfirmedAt || Date.now() - new Date(user.semesterConfirmedAt) > 150 * 864e5;
  if (!user?.semester || !stale || gone) return null;
  const upd = async (a, s) => { await api.confirmSemester(a, s); setUser({ ...user, semester: s || user.semester, semesterConfirmedAt: new Date().toISOString() }); setGone(true); };
  return <div className="strip row between wrapflex"><span>Still in <b>{user.semester}{['st', 'nd', 'rd'][user.semester - 1] || 'th'} Semester</b>?</span><span className="row"><button className="btn sm" onClick={() => upd('CONFIRM')}>Confirm</button><select style={{ width: 'auto' }} defaultValue="" onChange={e => e.target.value && upd('UPDATE', +e.target.value)}><option value="" disabled>Update</option>{[1, 2, 3, 4, 5, 6, 7, 8].map(n => <option key={n} value={n}>Sem {n}</option>)}</select></span></div>;
}

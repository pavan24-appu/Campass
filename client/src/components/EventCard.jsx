import { useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api';
import { useApp } from '../context/AppContext';
import { ClickAway, fmt, price } from './Common';
import { MoreIcon } from './Icons';
import { CONTACT_EMAIL } from '../utils';
import TypeBadge from './TypeBadge';
export function CardMenu({ event }) {
  const [o, setO] = useState(false); const { notify } = useApp();
  const link = `${location.origin}/events/${event._id}`;
  const gcal = `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${encodeURIComponent(event.title)}&dates=${new Date(event.startTime).toISOString().replace(/[-:]|\.\d{3}/g, '')}/${new Date(event.endTime).toISOString().replace(/[-:]|\.\d{3}/g, '')}&location=${encodeURIComponent(event.venue)}`;
  return <ClickAway onAway={() => setO(false)}><button className="icon" aria-label="More" onClick={() => setO(!o)}><MoreIcon /></button>
    {o && <div className="menu" onClick={() => setO(false)}>
      <a href={`https://wa.me/?text=${encodeURIComponent(`${event.title} – register on Campass: ${link}`)}`} target="_blank" rel="noreferrer">Copy / Share link (WhatsApp)</a>
      <button onClick={() => { navigator.clipboard?.writeText(link); notify({ text: 'Link copied' }); }}>Copy share link</button>
      <a href={gcal} target="_blank" rel="noreferrer">Add to Google Calendar</a>
      <a href={event.rulebookUrl || event.posterUrl || '#'} target="_blank" rel="noreferrer">Download rulebook / poster</a>
      <button onClick={async () => { await api.bookmark(event._id); notify({ text: 'Bookmarked' }); }}>Bookmark event</button>
      <button onClick={() => { const c = event.coordinator?.phone ? `tel:${event.coordinator.phone}` : (event.coordinator?.email || CONTACT_EMAIL) && `mailto:${event.coordinator?.email || CONTACT_EMAIL}`; c ? window.open(c) : notify({ text: 'No contact has been added for this event' }); }}>Contact coordinator</button></div>}</ClickAway>;
}
// state: none | registered | waitlisted. Button flips immediately after the one-tap.
export function SoloCard({ event, myReg, onRegister, busy }) {
  const full = event.availableSeats === 0; const pct = 100 - Math.round(event.availableSeats * 100 / event.capacity);
  return <div className="card"><div className="row between"><span className="row" style={{ gap: 6 }}><TypeBadge type="SOLO" /><span className="badge">{event.clubName}</span></span><CardMenu event={event} /></div>
    <h3 style={{ margin: '8px 0 2px' }}><Link to={`/events/${event._id}`} style={{ textDecoration: 'none' }}>{event.title}</Link></h3>
    <div className="muted" style={{ fontSize: 14 }}>{fmt(event.startTime)} · {event.venue}</div>
    <div className="row between" style={{ margin: '12px 0 6px' }}><b style={{ fontSize: 20 }}>{price(event.fee)}</b><span className={`badge ${full ? 'warn' : 'ok'}`}>{full ? 'Full' : `${event.availableSeats} seats left`}</span></div>
    <div className="bar"><i style={{ width: `${pct}%` }} /></div>
    <div className="sticky-cta" style={{ marginTop: 14 }}>{myReg?.status === 'CONFIRMED' ? <Link to="/passes" className="btn ok" style={{ textDecoration: 'none', display: 'block', textAlign: 'center' }}>View Pass</Link>
      : myReg?.status === 'PENDING_PAYMENT' ? <Link to="/passes" className="btn brand" style={{ textDecoration: 'none', display: 'block', textAlign: 'center' }}>{myReg.paymentStatus === 'SUBMITTED' ? 'Payment being verified' : 'Complete payment'}</Link>
      : myReg?.status === 'WAITLISTED' ? <button className="btn ghost" style={{ width: '100%' }} disabled>On waitlist</button>
      : <button className={`btn ${full ? 'ghost' : 'brand'}`} style={{ width: '100%' }} disabled={busy || !event.registrationOpen} onClick={() => onRegister(event)}>{!event.registrationOpen ? 'Registration closed' : full ? 'Join Waitlist' : 'Register'}</button>}</div></div>;
}

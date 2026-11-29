import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import { ClickAway, useExit } from './Common';
import { MenuIcon, BellIcon, QrIcon, MoreIcon, CloseIcon } from './Icons';
import { CONTACT_EMAIL } from '../utils';
export default function Header({ hasUrgent }) {
  const { user, staff, view, setView, theme, setTheme, signOut, effectiveRole } = useApp();
  const [drawer, setDrawer] = useState(false); const [menu, setMenu] = useState(false); const nav = useNavigate();
  const [leaving, close] = useExit(() => setDrawer(false));
  const swipe = useRef(0);   // swipe the side menu left to close it
  useEffect(() => { if (!drawer) return; const h = (e) => { if (e.key === 'Escape') close(); }; document.addEventListener('keydown', h); return () => document.removeEventListener('keydown', h); }); const go = (p) => { setMenu(false); nav(p); };
  const L = ({ to, children }) => <NavLink to={to} onClick={close} className={({ isActive }) => (isActive ? 'active' : '')}>{children}</NavLink>;
  const role = effectiveRole;
  return <><header className="header"><div className="wrap">
    <button className="icon" aria-label="Menu" onClick={() => setDrawer(true)}><MenuIcon /></button><Link to="/" className="logo"><img src="/logo.png" alt="" />Campass</Link><div className="grow" />
    {user && <><button className="icon" aria-label="Notifications" onClick={() => nav('/announcements')}><BellIcon />{hasUrgent && <i className="dot" />}</button>
      <button className="icon desktop-only" aria-label="My QR passes" onClick={() => nav('/passes')}><QrIcon /></button>
      <ClickAway onAway={() => setMenu(false)}><button className="icon" aria-label="Account menu" onClick={() => setMenu(!menu)}><MoreIcon /></button>
        {menu && <div className="menu">
          <button onClick={() => go('/account/passport')}>My Student Passport</button><button onClick={() => go('/account/squads')}>Saved Squads</button>
          <button onClick={() => go('/payments')}>Payment History & Receipts</button><button onClick={() => go('/account/certificates')}>Certificates Vault</button><hr />
          {staff && <button onClick={() => { setView(view === 'STUDENT' ? 'STAFF' : 'STUDENT'); setMenu(false); nav('/'); }}>Switch to {view === 'STUDENT' ? `${user.role.toLowerCase()} view` : 'Student view'}</button>}
          <button onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}>{theme === 'dark' ? '☀ Light theme' : '🌙 Dark theme'}</button>
          {CONTACT_EMAIL && <a href={`mailto:${CONTACT_EMAIL}?subject=Campass%20issue`}>Help Desk / Report Issue</a>}<hr /><button onClick={() => { signOut(); nav('/login'); }}>Sign out</button></div>}</ClickAway></>}
  </div></header>
  {drawer && <><div className={`drawer-shade ${leaving ? 'leaving' : ''}`} onClick={close} /><aside className={`drawer ${leaving ? 'leaving' : ''}`} onTouchStart={(e) => { swipe.current = e.touches[0].clientX; }} onTouchEnd={(e) => { if (swipe.current - e.changedTouches[0].clientX > 60) close(); }}><div className="row between"><Link to="/" className="logo" onClick={close}><img src="/logo.png" alt="" />Campass</Link><button className="icon" aria-label="Close menu" onClick={close}><CloseIcon /></button></div>
    <h4>Main feeds</h4><L to="/">Home (All Events)</L><L to="/hackathons">Hackathon Arena</L><L to="/teams-events">Team Competitions</L><L to="/solo">Solo Workshops</L>
    <h4>Personal</h4><L to="/passes">My Passes (QR Wallet)</L>{user?.role !== 'VOLUNTEER' && <L to="/payments">My Payments</L>}<L to="/my-teams">My Teams</L><L to="/calendar">Campus Calendar</L><L to="/announcements">Announcements Feed</L>
    {['VOLUNTEER', 'ORGANIZER', 'ADMIN'].includes(role) && <><h4>Staff</h4><L to="/scanner">Launch QR Scanner</L></>}
    {['VOLUNTEER', 'ADMIN'].includes(role) && <L to="/registrations">Event Registrations</L>}
    {['ORGANIZER', 'ADMIN'].includes(role) && <L to="/organizer">Organizer Dashboard</L>}{['ORGANIZER', 'ADMIN'].includes(role) && <L to="/invitations">WhatsApp Invitations</L>}{role === 'ADMIN' && <L to="/admin">Admin Panel (create events)</L>}</aside></>}</>;
}

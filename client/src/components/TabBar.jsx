import { Link, useLocation } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import { HomeIcon, CalendarIcon, TicketIcon, TeamIcon, UserIcon, QrIcon, ManageIcon } from './Icons';

// Bottom navigation for phones (hidden on wider screens by CSS). The server still checks every permission.
const MANAGE = { VOLUNTEER: ['/registrations', 'People'], ORGANIZER: ['/organizer', 'Manage'], ADMIN: ['/admin', 'Admin'] };
export default function TabBar() {
  const { user, effectiveRole } = useApp(); const { pathname } = useLocation();
  if (!user) return null;
  const starts = (...p) => p.some(x => pathname.startsWith(x));
  const home = { to: '/', label: 'Home', Icon: HomeIcon, on: pathname === '/' || starts('/events', '/solo', '/hackathons', '/teams-events') };
  const passes = { to: '/passes', label: 'Passes', Icon: TicketIcon, on: starts('/passes') };
  const account = { to: '/account/passport', label: 'Account', Icon: UserIcon, on: starts('/account', '/payments') };
  const m = MANAGE[effectiveRole];
  const items = m
    ? [home, { to: '/scanner', label: 'Scan', Icon: QrIcon, on: starts('/scanner') }, { to: m[0], label: m[1], Icon: ManageIcon, on: starts(m[0], ...(effectiveRole === 'VOLUNTEER' ? [] : ['/invitations'])) }, passes, account]
    : [home, { to: '/calendar', label: 'Calendar', Icon: CalendarIcon, on: starts('/calendar') }, passes, { to: '/my-teams', label: 'Teams', Icon: TeamIcon, on: starts('/my-teams') }, account];
  const active = items.findIndex(x => x.on);
  return <nav className="tabbar" aria-label="Main">
    <i style={{ '--i': Math.max(active, 0), opacity: active < 0 ? 0 : 1 }} />
    {items.map(({ to, label, Icon, on }) => <Link key={to} to={to} aria-current={on ? 'page' : undefined}><Icon /><span>{label}</span></Link>)}
  </nav>;
}

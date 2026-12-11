import { useEffect } from 'react';
import { Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { useApp } from './context/AppContext';
import Header from './components/Header';
import PayModal from './components/PayModal';
import Footer from './components/Footer';
import { Skeleton } from './components/Skeleton';
import TabBar from './components/TabBar';
import { Toast } from './components/Common';
import Home from './pages/Home'; import EventDetail from './pages/EventDetail'; import Passes from './pages/Passes'; import Scanner from './pages/Scanner';
import Organizer from './pages/Organizer'; import Admin from './pages/Admin'; import Account from './pages/Account'; import Login from './pages/Login';
import ResetPassword from './pages/ResetPassword';
import Invitations from './pages/Invitations'; import Registrations from './pages/Registrations'; import Payments from './pages/Payments';
import { Announcements, Calendar, MyTeams, JoinInvite } from './pages/Misc';
// Client guards are UX only – the server enforces every role check.
const Guard = ({ roles, children }) => { const { user, loading, effectiveRole } = useApp(); const loc = useLocation();
  if (loading) return <main className="wrap stack" aria-busy="true"><Skeleton h={36} w="50%" /><Skeleton h={120} /><Skeleton h={120} /></main>; if (!user) return <Navigate to="/login" state={{ from: loc }} replace />;
  if (roles && !roles.includes(effectiveRole)) return <Navigate to="/" replace />; return children; };
export default function App() {
  const { toast, notify } = useApp();
  const { pathname } = useLocation();
  useEffect(() => { window.scrollTo({ top: 0, behavior: 'instant' }); }, [pathname]);   // new page starts at the top
  return <><Header /><Routes>
    <Route path="/login" element={<Login />} /><Route path="/reset-password" element={<ResetPassword />} />
    <Route path="/" element={<Guard><Home /></Guard>} /><Route path="/solo" element={<Guard><Home only="solo" /></Guard>} />
    <Route path="/hackathons" element={<Guard><Home only="hack" /></Guard>} /><Route path="/teams-events" element={<Guard><Home only="team" /></Guard>} />
    <Route path="/events/:id" element={<Guard><EventDetail /></Guard>} /><Route path="/join/:code" element={<JoinInvite />} />
    <Route path="/passes" element={<Guard><Passes /></Guard>} /><Route path="/my-teams" element={<Guard><MyTeams /></Guard>} />
    <Route path="/calendar" element={<Guard><Calendar /></Guard>} /><Route path="/announcements" element={<Guard><Announcements /></Guard>} />
    <Route path="/account/:tab?" element={<Guard><Account /></Guard>} />
    <Route path="/scanner" element={<Guard roles={['VOLUNTEER', 'ORGANIZER', 'ADMIN']}><Scanner /></Guard>} />
    <Route path="/organizer" element={<Guard roles={['ORGANIZER', 'ADMIN']}><Organizer /></Guard>} />
    <Route path="/payments" element={<Guard><Payments /></Guard>} />
    <Route path="/registrations" element={<Guard roles={['VOLUNTEER', 'ADMIN']}><Registrations /></Guard>} />
    <Route path="/invitations" element={<Guard roles={['ORGANIZER', 'ADMIN']}><Invitations /></Guard>} />
    <Route path="/admin" element={<Guard roles={['ADMIN']}><Admin /></Guard>} />
    <Route path="*" element={<Navigate to="/" />} /></Routes><Footer /><TabBar /><PayModal /><Toast toast={toast} clear={() => notify(null)} /></>;
}

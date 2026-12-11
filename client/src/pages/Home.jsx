import { useEffect, useMemo, useState, useCallback } from 'react';
import { useLocation } from 'react-router-dom';
import { api } from '../api';
import { useApp } from '../context/AppContext';
import { useRegister } from '../hooks/useRegister';
import { GridSkeleton, Skeleton } from '../components/Skeleton';
import { SoloCard } from '../components/EventCard';
import { ProfileModal, QuestionsModal } from '../components/Modals';
import { UtilityStrip, Hero, HackathonArena, TeamCompetitions, SemesterBanner } from '../components/Widgets';
export default function Home({ only }) {
  const { user } = useApp(); const loc = useLocation();
  const [events, setEvents] = useState([]); const [regs, setRegs] = useState([]); const [ann, setAnn] = useState([]);
  const [loaded, setLoaded] = useState(false); const [q, setQ] = useState(''); const [filters, setFilters] = useState({ free: false, open: false, type: 'ALL' });
  const load = useCallback(async () => { try { const [e, r, a] = await Promise.all([api.events(), api.myRegs(), api.announcements()]); setEvents(e.events); setRegs(r.registrations); setAnn(a.announcements); } finally { setLoaded(true); } }, []);
  useEffect(() => { load(); }, [load]);
  const reg = useRegister(load);
  const mine = useMemo(() => Object.fromEntries(regs.map(r => [r.eventId._id || r.eventId, r])), [regs]);
  const vis = useMemo(() => events.filter(e => (!filters.free || e.fee === 0) && (!filters.open || e.availableSeats > 0) && (filters.type === 'ALL' || e.type === filters.type) && (!q || (e.title + e.clubName + e.venue).toLowerCase().includes(q.toLowerCase()))), [events, filters, q]);
  const solo = vis.filter(e => e.type === 'SOLO'), team = vis.filter(e => e.type === 'TEAM'), hack = vis.filter(e => e.type === 'HACKATHON');
  const flagship = events.filter(e => new Date(e.endTime) > new Date()).sort((a, b) => (b.hackathon?.prizePool || 0) - (a.hackathon?.prizePool || 0))[0];
  const show = (k) => !only || only === k;
  if (!loaded) return <main className="wrap stack" aria-busy="true"><Skeleton h={220} r={18} /><Skeleton h={44} w="min(560px,100%)" /><Skeleton h={28} w={220} /><GridSkeleton /></main>;
  return <main className="wrap stack">
    {user && !only && <><UtilityStrip regs={regs} announcements={ann} /><SemesterBanner /></>}
    {!only && <Hero flagship={flagship} filters={filters} setFilters={setFilters} q={q} setQ={setQ} />}
    {show('solo') && <section><div className="row between" style={{ marginBottom: 12 }}><h2>Workshops & Solo Events</h2><span className="muted">{solo.length} events</span></div>
      <div className="grid">{solo.map(e => <SoloCard key={e._id} event={e} myReg={mine[e._id]} busy={reg.busy} onRegister={reg.register} />)}{!solo.length && <p className="muted">Nothing matches your filters.</p>}</div></section>}
    {show('hack') && <HackathonArena events={hack} />}
    {show('team') && <TeamCompetitions events={team} />}
    {reg.modal?.kind === 'profile' && <ProfileModal fields={reg.modal.fields} onSubmit={reg.submitProfile} onClose={reg.closeModal} />}
    {reg.modal?.kind === 'questions' && <QuestionsModal questions={reg.modal.questions} onSubmit={reg.submitAnswers} onClose={reg.closeModal} />}
  </main>;
}

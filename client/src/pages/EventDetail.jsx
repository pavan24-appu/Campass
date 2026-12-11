import TypeBadge from '../components/TypeBadge';
import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { api } from '../api';
import { useApp } from '../context/AppContext';
import { useRegister } from '../hooks/useRegister';
import { Accordion, Countdown, fmt, price } from '../components/Common';
import { TeamBuilder } from '../components/Widgets';
import { ProfileModal, QuestionsModal } from '../components/Modals';
export default function EventDetail() {
  const { id } = useParams(); const { notify } = useApp(); const [e, setE] = useState(null); const [regs, setRegs] = useState([]); const [tb, setTb] = useState(false); const [links, setLinks] = useState({ github: '', demo: '', slides: '' });
  const load = () => Promise.all([api.event(id), api.myRegs()]).then(([a, b]) => { setE(a.event); setRegs(b.registrations); });
  useEffect(() => { load(); }, [id]);
  const reg = useRegister(load);
  if (!e) return <main className="wrap stack">Loading…</main>;
  const mine = regs.find(r => (r.eventId._id || r.eventId) === e._id && r.status === 'CONFIRMED'); const h = e.hackathon;
  const submit = async () => { try { await api.submitProject(mine.teamId._id, links); notify({ text: 'Submission saved' }); } catch (x) { notify({ text: x.message }); } };
  return <main className="wrap stack">
    <section className={e.type === 'HACKATHON' ? 'arena' : 'hero'}><TypeBadge type={e.type} /><h1 style={{ margin: '8px 0' }}>{e.title}</h1><div className="muted" style={{ color: 'inherit', opacity: .8 }}>{e.clubName} · {fmt(e.startTime)} · {e.venue}</div>
      {h && <><div style={{ font: '600 32px var(--font)', margin: '12px 0' }}>₹{h.prizePool?.toLocaleString('en-IN')} <span style={{ fontSize: 14, opacity: .7 }}>prize pool</span></div><div className="chips">{h.tracks.map(t => <span className="badge" key={t}>{t}</span>)}</div></>}
      <Countdown to={e.startTime} /><div className="row wrapflex"><b>{price(e.fee)}</b><span>·</span><span>{e.availableSeats} {e.type === 'SOLO' ? 'seats' : 'team slots'} left</span>
        {mine ? <span className="badge ok">Registered ✓</span> : e.type === 'SOLO' ? <button className="btn" disabled={reg.busy} onClick={() => reg.register(e)}>{e.availableSeats ? 'Register' : 'Join waitlist'}</button> : <button className="btn" onClick={() => setTb(true)}>Register team</button>}</div></section>
    <div><Accordion title="About" defaultOpen><p>{e.description || 'Details coming soon.'}</p></Accordion>
      {h?.problemStatements?.length > 0 && <Accordion title="Problem Statements">{h.problemStatements.map(p => <div key={p.title} style={{ marginBottom: 10 }}><b>{p.title}</b><div className="muted">{p.body}</div></div>)}</Accordion>}
      {h?.rubric?.length > 0 && <Accordion title="Judging Rubric"><table><tbody>{h.rubric.map(r => <tr key={r.criterion}><td>{r.criterion}</td><td style={{ textAlign: 'right' }}><b>{r.weight}%</b></td></tr>)}</tbody></table></Accordion>}
      {h?.timeline?.length > 0 && <Accordion title="Timeline">{h.timeline.map(t => <div className="row between" key={t.label} style={{ padding: '6px 0' }}><span>{t.label}</span><span className="muted">{fmt(t.at)}</span></div>)}</Accordion>}
      {e.type === 'HACKATHON' && <Accordion title={mine ? 'Project Submission' : 'Project Submission (unlocks after registration)'} defaultOpen={!!mine}>
        <div className={mine ? '' : 'lock'}>{['github', 'demo', 'slides'].map(k => <div className="field" key={k}><label>{{ github: 'GitHub repository', demo: 'Live demo link', slides: 'Slide deck link' }[k]}</label><input type="url" disabled={!mine} placeholder="https://" value={links[k]} onChange={x => setLinks({ ...links, [k]: x.target.value })} /></div>)}<button className="btn brand" disabled={!mine || !links.github} onClick={submit}>Save submission</button></div></Accordion>}</div>
    {tb && <TeamBuilder event={e} onClose={() => { setTb(false); load(); }} />}
    {reg.modal?.kind === 'profile' && <ProfileModal fields={reg.modal.fields} onSubmit={reg.submitProfile} onClose={reg.closeModal} />}
    {reg.modal?.kind === 'questions' && <QuestionsModal questions={reg.modal.questions} onSubmit={reg.submitAnswers} onClose={reg.closeModal} />}
  </main>;
}

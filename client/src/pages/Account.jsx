import { useEffect, useState } from 'react';
import { useParams, NavLink, Navigate, Link } from 'react-router-dom';
import { api } from '../api';
import { useApp } from '../context/AppContext';
export default function Account() {
  const { tab = 'passport' } = useParams(); const { user, setUser, notify } = useApp(); const [f, setF] = useState({ phoneNumber: user.phoneNumber || '', githubUrl: user.githubUrl || '', linkedinUrl: user.linkedinUrl || '', tshirtSize: user.tshirtSize || '', whatsappOptIn: !!user.whatsappOptIn }); const [certs, setCerts] = useState([]);
  useEffect(() => { if (tab === 'certificates') api.certificates().then(r => setCerts(r.certificates)); }, [tab]);
  const save = async () => { try { const r = await api.passport(Object.fromEntries(Object.entries(f).filter(([, v]) => v !== ''))); setUser(r.user); notify({ text: 'Passport saved' }); } catch (e) { notify({ text: e.message }); } };
  const get = (path, name) => api.download(path, name).catch(e => notify({ text: e.message }));
  const Lock = ({ l, v }) => <div className="field"><label>{l}</label><input value={v || ''} disabled /></div>;
  if (tab === 'payments') return <Navigate to="/payments" replace />;
  return <main className="wrap stack" style={{ maxWidth: 640 }}><div className="chips scroller">{['passport', 'squads', 'payments', 'certificates'].map(t => <NavLink key={t} to={`/account/${t}`} className={`chip ${tab === t ? 'on' : ''}`} style={{ textDecoration: 'none' }}>{t[0].toUpperCase() + t.slice(1)}</NavLink>)}</div>
    {tab === 'passport' && <div className="card"><h2>Student Passport</h2><p className="muted">Name and USN are locked after sign-up.</p><Lock l="Name" v={user.fullName} /><Lock l="USN" v={user.usn} /><Lock l="Branch" v={user.branch} /><Lock l="Semester" v={user.semester} />
      {[['phoneNumber', 'Phone'], ['githubUrl', 'GitHub URL'], ['linkedinUrl', 'LinkedIn URL']].map(([k, l]) => <div className="field" key={k}><label>{l}</label><input value={f[k]} onChange={e => setF({ ...f, [k]: e.target.value })} /></div>)}
      <div className="field"><label>T-shirt size</label><select value={f.tshirtSize} onChange={e => setF({ ...f, tshirtSize: e.target.value })}><option value="">—</option>{['XS', 'S', 'M', 'L', 'XL', 'XXL'].map(s => <option key={s}>{s}</option>)}</select></div>
      <label className="row" style={{ marginBottom: 14 }}><input type="checkbox" style={{ width: 'auto' }} checked={f.whatsappOptIn} onChange={e => setF({ ...f, whatsappOptIn: e.target.checked })} /> Send my event invitations and QR passes to this number on WhatsApp</label><button className="btn brand" onClick={save}>Save</button></div>}
    {tab === 'passport' && <div className="card row between wrapflex"><span><b>Password</b><div className="muted">Change it with a code sent to {user.email}</div></span><Link to="/reset-password" className="btn ghost sm" style={{ textDecoration: 'none' }}>Change password</Link></div>}
    {tab === 'squads' && <div className="card"><h2>Saved Squads</h2>{user.savedSquads?.map(s => <div key={s._id} style={{ padding: '10px 0', borderBottom: '1px solid var(--line)' }}><b>{s.name}</b><div className="muted">{s.members.map(m => m.name).join(', ')}</div></div>)}{!user.savedSquads?.length && <p className="muted">Squads you form are saved here for one-tap reuse.</p>}</div>}
    {tab === 'certificates' && <div className="card"><h2>Certificates Vault</h2>{certs.map(c => <div key={c._id} className="row between" style={{ padding: '8px 0' }}><span>{c.eventId.title}<div className="muted" style={{ fontSize: 13 }}>ID {c.certificateId} · verified</div></span><button className="btn ghost sm" onClick={() => get(`/certificates/${c._id}/pdf`, 'certificate.pdf')}>Download</button></div>)}{!certs.length && <p className="muted">Certificates appear here after you're checked in at an event.</p>}</div>}</main>;
}

import { useState } from 'react';
import { GoogleLogin, GoogleOAuthProvider } from '@react-oauth/google';
import { useNavigate, Link } from 'react-router-dom';
import { api, setToken, MOCK } from '../api';
import { useApp } from '../context/AppContext';
import { ProfileModal } from '../components/Modals';
import PasswordInput from '../components/PasswordInput';
const GOOGLE_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID;
const blank = { email: '', password: '', fullName: '', usn: '', phoneNumber: '', collegeName: '', branch: '', semester: '', whatsappOptIn: false };
export default function Login() {
  const { setUser, refresh, notify } = useApp(); const nav = useNavigate();
  const [mode, setMode] = useState('LOGIN'); const [type, setType] = useState('INTERNAL'); const [f, setF] = useState(blank); const [busy, setBusy] = useState(false); const [missing, setMissing] = useState(null);
  const signup = mode === 'SIGNUP';
  const done = () => { const next = sessionStorage.getItem('campass_after_login'); sessionStorage.removeItem('campass_after_login'); nav(next || '/'); };
  const after = (r) => { setUser(r.user); if (r.onboarding?.missing?.length) setMissing(r.onboarding.missing); else done(); };
  const submit = async (e) => {
    e.preventDefault(); setBusy(true);
    try {
      const body = signup ? {
        email: f.email, password: f.password, fullName: f.fullName, phoneNumber: f.phoneNumber, studentType: type,
        ...(f.usn && { usn: f.usn }), ...(type === 'EXTERNAL' && { collegeName: f.collegeName }),
        ...(f.branch && { branch: f.branch }), ...(f.semester && { semester: Number(f.semester) }), whatsappOptIn: f.whatsappOptIn,
      } : { email: f.email, password: f.password };
      const r = signup ? await api.register(body) : await api.login(body);
      setToken(r.token); after(r);
    } catch (x) { notify({ text: x.message }); }
    setBusy(false);
  };
  const onGoogle = async (cred) => { try { const r = await api.google(cred.credential, type, f.collegeName); setToken(r.token); after(r); } catch (e) { notify({ text: e.message }); } };
  const input = (key, label, props = {}) => <div className="field"><label>{label}</label><input value={f[key]} onChange={e => setF({ ...f, [key]: e.target.value })} {...props} /></div>;
  return <main className="wrap auth">
    <div className="auth-intro"><img src="/logo.png" alt="Campass icon" /><h1>Every campus event, one pass</h1><p>Find workshops, competitions and hackathons, register in a few taps and walk in with your QR code.</p></div>
    <div className="card auth-card">
    {MOCK ? <button className="btn brand" onClick={async () => { await refresh(); nav('/'); }}>Continue with demo account</button> : <>
      <div className="tabs">{[['LOGIN', 'Sign in'], ['SIGNUP', 'Create account']].map(([k, l]) => <button key={k} type="button" className={mode === k ? 'on' : ''} onClick={() => setMode(k)}>{l}</button>)}</div>
      <form onSubmit={submit}>
        {signup && <div className="chips" style={{ marginBottom: 12 }}>{[['INTERNAL', 'My college'], ['EXTERNAL', 'Other college']].map(([k, l]) => <button key={k} type="button" className={`chip ${type === k ? 'on' : ''}`} onClick={() => setType(k)}>{l}</button>)}</div>}
        {signup && input('fullName', 'Full name', { required: true, minLength: 2, autoComplete: 'name' })}
        {signup && input('usn', type === 'INTERNAL' ? 'USN' : 'USN (optional)', { required: type === 'INTERNAL', placeholder: '01JST25UAI001', onChange: e => setF({ ...f, usn: e.target.value.toUpperCase().replace(/\s/g, '') }) })}
        {signup && type === 'EXTERNAL' && input('collegeName', 'College name', { required: true })}
        {input('email', 'Email', { type: 'email', required: true, autoComplete: 'email' })}
        <div className="field"><label htmlFor="password">{signup ? 'Password (8 or more characters)' : 'Password'}</label>
          <PasswordInput key={mode} id="password" value={f.password} onChange={e => setF({ ...f, password: e.target.value })} required minLength={signup ? 8 : 1} autoComplete={signup ? 'new-password' : 'current-password'} />
          {!signup && <Link to="/reset-password" className="forgot" onClick={() => sessionStorage.setItem('campass_reset_email', f.email)}>Forgot password?</Link>}</div>
        {signup && input('phoneNumber', 'Mobile number', { required: true, inputMode: 'numeric', maxLength: 10, pattern: '[6-9][0-9]{9}' })}
        {signup && input('branch', 'Branch (optional)')}
        {signup && <div className="field"><label>Semester (optional)</label><select value={f.semester} onChange={e => setF({ ...f, semester: e.target.value })}><option value="">—</option>{[1, 2, 3, 4, 5, 6, 7, 8].map(n => <option key={n}>{n}</option>)}</select></div>}
        {signup && <label className="row" style={{ marginBottom: 12 }}><input type="checkbox" style={{ width: 'auto' }} checked={f.whatsappOptIn} onChange={e => setF({ ...f, whatsappOptIn: e.target.checked })} /> Send my event invitations and QR passes to this number on WhatsApp</label>}
        {signup && <p className="muted" style={{ fontSize: 13 }}>Check your name and USN. They are locked after sign-up.</p>}
        <button className="btn brand" style={{ width: '100%' }} disabled={busy}>{signup ? 'Create account' : 'Sign in'}</button>
      </form>
      {GOOGLE_ID && <GoogleOAuthProvider clientId={GOOGLE_ID}><GoogleLogin onSuccess={onGoogle} onError={() => notify({ text: 'Google sign-in failed' })} text="continue_with" shape="pill" size="large" /></GoogleOAuthProvider>}
    </>}
    </div>
    {missing && <ProfileModal fields={missing} locked onClose={() => {}} onSubmit={async (v) => { try { const r = await api.onboard(v); setUser(r.user); if (!r.onboarding?.missing?.length) { setMissing(null); done(); } else setMissing(r.onboarding.missing); } catch (e) { notify({ text: e.message }); } }} />}
  </main>;
}

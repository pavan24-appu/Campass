import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api, setToken } from '../api';
import { useApp } from '../context/AppContext';
import PasswordInput from '../components/PasswordInput';

// Used both for "forgot password" and for changing it while signed in
export default function ResetPassword() {
  const { user, setUser, notify } = useApp(); const nav = useNavigate();
  const [typed, setEmail] = useState(() => sessionStorage.getItem('campass_reset_email') || '');
  const email = user?.email || typed;              // the account loads a moment after the page
  const [sent, setSent] = useState(false); const [code, setCode] = useState(''); const [password, setPassword] = useState(''); const [again, setAgain] = useState('');
  const [busy, setBusy] = useState(false); const [wait, setWait] = useState(0); const [problem, setProblem] = useState('');
  useEffect(() => { if (!wait) return; const t = setTimeout(() => setWait(wait - 1), 1000); return () => clearTimeout(t); }, [wait]);
  const run = async (fn) => { setBusy(true); setProblem(''); try { await fn(); } catch (e) { setProblem(e.message); } setBusy(false); };
  const send = () => run(async () => { await api.forgotPassword(email.trim()); setSent(true); setWait(60); });
  const save = () => run(async () => {
    if (password !== again) throw new Error('The two passwords do not match');
    const r = await api.resetPassword({ email: email.trim(), code, password });
    setToken(r.token); setUser(r.user); sessionStorage.removeItem('campass_reset_email'); notify({ text: 'Password changed. You are signed in.' }); nav('/');
  });

  return <main className="wrap stack narrow"><div className="card auth-card">
    <h2>{user ? 'Change password' : 'Reset password'}</h2>
    {!sent ? <form onSubmit={(e) => { e.preventDefault(); send(); }}>
      <p className="muted">We will email a 6-digit code to your account’s address.</p>
      <div className="field"><label htmlFor="reset-email">Email</label><input id="reset-email" type="email" autoComplete="email" required value={email} disabled={!!user} onChange={e => setEmail(e.target.value)} /></div>
      <button className="btn brand block" disabled={busy}>{busy ? 'Sending…' : 'Email me a code'}</button>
    </form> : <form onSubmit={(e) => { e.preventDefault(); save(); }}>
      <p className="muted">If an account uses <b>{email}</b>, a code is on its way. It works for 10 minutes. Check spam too.</p>
      <div className="field"><label htmlFor="reset-code">6-digit code</label><input id="reset-code" inputMode="numeric" autoComplete="one-time-code" required pattern="[0-9]{6}" maxLength={6} value={code} onChange={e => setCode(e.target.value.replace(/\D/g, ''))} /></div>
      <div className="field"><label htmlFor="new-password">New password (8 or more characters)</label><PasswordInput id="new-password" autoComplete="new-password" required minLength={8} maxLength={72} value={password} onChange={e => setPassword(e.target.value)} /></div>
      <div className="field"><label htmlFor="again-password">Repeat new password</label><PasswordInput id="again-password" autoComplete="new-password" required minLength={8} maxLength={72} value={again} onChange={e => setAgain(e.target.value)} /></div>
      <button className="btn brand block" disabled={busy}>Save new password</button>
      <div className="row between wrapflex" style={{ marginTop: 12 }}>
        <button type="button" className="textlink" disabled={busy || wait > 0} onClick={send}>{wait ? `Send again in ${wait}s` : 'Send a new code'}</button>
        {!user && <button type="button" className="textlink" onClick={() => { setSent(false); setCode(''); setProblem(''); }}>Use another email</button>}</div>
    </form>}
    {problem && <p className="strip urgent" role="alert">{problem}</p>}
    {!user && <p style={{ marginBottom: 0 }}><Link to="/login">Back to sign in</Link></p>}
  </div></main>;
}

import { useEffect, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { api } from '../api';
import { fmt } from '../components/Common';
import { useCheckout } from '../hooks/useCheckout';
import { useApp } from '../context/AppContext';
const CACHE = 'campass_passes_v2';            // v1 could hold QR codes that the gate rejects
try { localStorage.removeItem('campass_passes_v1'); } catch { /* storage can be switched off */ }
function WhatsAppPrompt() {
  const { user, setUser, notify } = useApp();
  if (!user || user.whatsappOptIn || !user.phoneNumber) return null;
  const enable = () => api.passport({ whatsappOptIn: true }).then(r => { setUser(r.user); notify({ text: 'WhatsApp passes turned on' }); }).catch(e => notify({ text: e.message }));
  return <div className="card row between wrapflex"><span>Get your invitations and QR passes on WhatsApp ({user.phoneNumber}).<div className="muted" style={{ fontSize: 13 }}>You can turn this off in Student Passport.</div></span><button className="btn brand sm" onClick={enable}>Yes, send them</button></div>;
}
export default function Passes() {
  const [regs, setRegs] = useState(() => JSON.parse(localStorage.getItem(CACHE) || '[]')); const [offline, setOffline] = useState(false);
  const pay = useCheckout();
  const load = () => api.myRegs().then(r => { setRegs(r.registrations); localStorage.setItem(CACHE, JSON.stringify(r.registrations)); setOffline(false); }).catch(() => setOffline(true));
  useEffect(() => { load(); const t = setInterval(load, 20000); return () => clearInterval(t); }, []);   // offline-friendly; picks up approvals
  const pending = regs.filter(r => r.status === 'PENDING_PAYMENT');
  // In "leader pays" teams only the leader sees the Pay button
  const canPay = (r) => !r.teamId || r.teamId.paymentMode !== 'LEADER_PAY' || r.teamId.leaderId === r.userId;
  const state = (r) => r.paymentStatus === 'SUBMITTED' ? 'Waiting for the organizer to verify your payment' : r.paymentStatus === 'CAPTURED' ? 'Paid – waiting for teammates to pay' : r.paymentStatus === 'REJECTED' ? `Not verified: ${r.rejectReason}` : canPay(r) ? 'Payment due' : 'Waiting for your team leader to pay';
  const ok = regs.filter(r => r.status === 'CONFIRMED'); const solo = ok.filter(r => !r.teamId), team = ok.filter(r => r.teamId);
  return <main className="wrap stack"><h1>My Passes</h1>{offline && <div className="strip">Offline – showing your last synced passes.</div>}
    <WhatsAppPrompt />
    {pending.length > 0 && <section><h2>Payments</h2>{pending.map(r => <div className="card row between wrapflex" key={r._id} style={{ marginTop: 12 }}><span><b>{r.eventId.title}</b><div className="muted">{state(r)}</div></span>
      {canPay(r) && !['SUBMITTED', 'CAPTURED'].includes(r.paymentStatus) && <button className="btn brand sm" onClick={() => pay.start(r._id, undefined, load)}>Pay now</button>}</div>)}</section>}
    <section><h2>Solo passes</h2><div className="grid" style={{ marginTop: 12 }}>{solo.map(r => <div className="card" key={r._id} style={{ textAlign: 'center' }}><h3>{r.eventId.title}</h3><div className="muted" style={{ marginBottom: 10 }}>{fmt(r.eventId.startTime)} · {r.eventId.venue}</div><div className="qr"><QRCodeSVG value={r.qrToken} size={200} level="M" /></div></div>)}{!solo.length && <p className="muted">No solo passes yet.</p>}</div></section>
    <section><h2>Team passes</h2><div className="grid" style={{ marginTop: 12 }}>{team.map(r => <div className="card" key={r._id}><div className="row between"><h3>{r.eventId.title}</h3><span className="badge">{r.teamId.teamName}</span></div>
      <div className="muted">{r.teamId.assignedTable ? `Table ${r.teamId.assignedTable} · ` : ''}{r.eventId.venue}</div>
      <div style={{ margin: '12px 0' }}>{r.roster?.map(m => <div key={m.usn} className="row between" style={{ padding: '4px 0' }}><span>{m.name}{m.isMe && ' (you)'}</span><span className={`badge ${m.checkedIn ? 'ok' : ''}`}>{m.checkedIn ? 'Checked in' : 'Not yet'}</span></div>)}</div>
      <div style={{ textAlign: 'center' }}><div className="muted" style={{ marginBottom: 6 }}>Your personal QR – each teammate scans separately</div><div className="qr"><QRCodeSVG value={r.qrToken} size={190} level="M" /></div></div></div>)}{!team.length && <p className="muted">No team passes yet.</p>}</div></section></main>;
}

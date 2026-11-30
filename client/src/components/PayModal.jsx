import { useEffect, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { api } from '../api';
import { useApp } from '../context/AppContext';
import { Modal } from './Common';
import { looksFake } from '../utr';
// Direct UPI: pay in any UPI app, then type the 12-digit UTR. The organizer verifies it before the pass is issued.
export default function PayModal() {
  const { paying, setPaying, notify } = useApp();
  const [o, setO] = useState(null); const [err, setErr] = useState(''); const [utr, setUtr] = useState(''); const [busy, setBusy] = useState(false);
  const close = () => { paying?.onDone?.(); setPaying(null); };
  useEffect(() => {
    setO(null); setErr(''); setUtr('');
    if (!paying) return;
    let live = true;
    api.createOrder(paying.registrationId, paying.couponCode).then(r => {
      if (!live) return;
      if (r.free) { notify({ text: 'Registered!' }); paying.onDone?.(); setPaying(null); } else setO(r);
    }).catch(e => live && setErr(e.message));
    return () => { live = false; };
  }, [paying?.registrationId]);
  if (!paying) return null;
  const copy = async (text, done) => { try { await navigator.clipboard.writeText(text); notify({ text: done }); } catch { notify({ text: `Could not copy. Type it in: ${text}`, ms: 8000 }); } };
  const fake = utr.length === 12 && looksFake(utr);
  const submit = async () => {
    setBusy(true); setErr('');
    try { await api.submitUtr(o.paymentId, utr); setO({ ...o, status: 'SUBMITTED' }); } catch (e) { setErr(e.message); }
    setBusy(false);
  };
  return <Modal title="Pay with UPI" onClose={close}>
    {!o && !err && <p>Loading…</p>}
    {o?.status === 'SUBMITTED' && <><p><b>Payment submitted for verification.</b></p><p className="muted">The organizer will match your UTR with their statement. Your QR pass appears in My Passes after approval.</p><button className="btn brand" style={{ width: '100%' }} onClick={close}>Done</button></>}
    {o && o.status !== 'SUBMITTED' && <div style={{ display: 'grid', gap: 12 }}>
      {o.rejectReason && <div className="strip urgent">Not verified: {o.rejectReason}</div>}
      <div style={{ textAlign: 'center' }}><div className="muted">{o.name}</div><h1>₹{(o.amount / 100).toFixed(2)}</h1></div>
      {o.intent ? <a className="btn brand" style={{ textDecoration: 'none' }} href={o.upiUri}>Pay with UPI app (on this phone)</a>
        : <p className="muted" style={{ margin: 0, fontSize: 14 }}><b>Paying on this phone:</b> copy the UPI ID, open your UPI app, choose to pay a UPI ID, paste it and enter the exact amount.</p>}
      <div className="row between card"><span className="grow" style={{ minWidth: 0 }}><div className="muted" style={{ fontSize: 13 }}>{o.payeeName}</div><b style={{ overflowWrap: 'anywhere' }}>{o.upiId}</b></span><button className="btn brand sm" onClick={() => copy(o.upiId, 'UPI ID copied')}>Copy ID</button></div>
      <div className="row between card"><span><div className="muted" style={{ fontSize: 13 }}>Amount</div><b>₹{(o.amount / 100).toFixed(2)}</b></span><button className="btn ghost sm" onClick={() => copy((o.amount / 100).toFixed(2), 'Amount copied')}>Copy amount</button></div>
      <div style={{ textAlign: 'center' }}><div className="muted" style={{ marginBottom: 6 }}>Or scan with another phone</div><div className="qr"><QRCodeSVG value={o.upiUri} size={180} level="M" /></div></div>
      <div className="field" style={{ margin: 0 }}><label>After paying, enter the 12-digit UTR / transaction ID</label><input inputMode="numeric" maxLength={12} value={utr} onChange={e => setUtr(e.target.value.replace(/\D/g, ''))} placeholder="12 digits from your UPI app" aria-label="UTR" />
        {fake && <span role="alert" style={{ color: 'var(--bad)', fontSize: 13 }}>That does not look like a real UTR. Copy it from the payment in your UPI app.</span>}
        <span className="muted" style={{ fontSize: 12 }}>Open the payment in your UPI app to find it. Do not pay twice.</span></div>
      <button className="btn ok" disabled={utr.length !== 12 || fake || busy} onClick={submit}>I have paid – submit for verification</button>
    </div>}
    {err && <p style={{ color: 'var(--bad)' }}>{err}</p>}
  </Modal>;
}

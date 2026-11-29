import { useEffect, useRef, useState } from 'react';
import { Html5Qrcode } from 'html5-qrcode';
import { api } from '../api';
import { fmt } from '../components/Common';
// Turns a camera failure into something the person at the gate can act on
function cameraProblem(error) {
  const text = `${error?.name || ''} ${error?.message || error}`;
  if (!window.isSecureContext) return 'The camera only works on a secure address. Open the site using https://';
  if (/NotAllowed|Permission|denied|SecurityError/i.test(text)) return 'Camera access is blocked. Allow the camera for this site (tap the icon beside the web address, or check your phone’s browser settings), then reload the page.';
  if (/NotFound|DevicesNotFound|no camera/i.test(text)) return 'No camera was found on this device. Open this page on a phone or a computer with a camera.';
  if (/NotReadable|TrackStart|in use|Could not start video/i.test(text)) return 'The camera is busy. Close other apps or tabs that use it, then try again.';
  if (/not supported/i.test(text)) return 'This browser cannot use the camera. Open the site in Chrome or Safari, not inside WhatsApp or Instagram.';
  return `The camera could not start. Try Chrome or Safari and reload the page. (${text.trim().slice(0, 160)})`;
}

// Mobile-first volunteer scanner. GREEN = first scan, RED = duplicate/forged.
export default function Scanner() {
  const [events, setEvents] = useState([]); const [ev, setEv] = useState(''); const [cp, setCp] = useState(''); const [res, setRes] = useState(null); const [camera, setCamera] = useState('off'); const [problem, setProblem] = useState(''); const [ready, setReady] = useState(false); const on = camera === 'on';
  const alive = useRef(true); const [log, setLog] = useState([]);
  const lock = useRef(false); const scanner = useRef(null); const cfg = useRef({});
  const [loadError, setLoadError] = useState('');
  useEffect(() => { api.scannerEvents().then(r => { setEvents(r.events); if (r.events[0]) { setEv(r.events[0]._id); setCp(r.events[0].checkpoints?.[0] || ''); } })
    .catch(e => setLoadError(e.message)).finally(() => setReady(true)); }, []);
  const event = events.find(e => e._id === ev); cfg.current = { ev, cp };
  const onScan = async (text) => {
    if (lock.current) return; lock.current = true;
    try { const r = await api.scan({ token: text, checkpoint: cfg.current.cp, eventId: cfg.current.ev }); setRes(r); setLog(l => [{ ...r, t: new Date() }, ...l].slice(0, 20)); navigator.vibrate?.(r.result === 'OK' ? 80 : [200, 80, 200]); }
    catch (e) { setRes({ result: 'INVALID', reason: e.message }); }
    setTimeout(() => { lock.current = false; }, 1800);                  // debounce so one QR doesn't fire repeatedly
  };
  const halt = async () => { try { if (scanner.current?.isScanning) await scanner.current.stop(); } catch { /* already stopped */ } };
  const start = async () => {
    setProblem(''); setCamera('starting');
    try {
      scanner.current ||= new Html5Qrcode('reader');
      const run = (source) => scanner.current.start(source, { fps: 10, qrbox: (w, h) => { const side = Math.max(50, Math.floor(Math.min(w, h) * 0.75)); return { width: side, height: side }; } }, onScan, () => {});
      try { await run({ facingMode: 'environment' }); }
      catch (e) {                                   // some devices have no "back" camera: use whichever exists
        if (!/Overconstrained|NotFound/i.test(String(e?.message || e))) throw e;
        const [first] = await Html5Qrcode.getCameras(); if (!first) throw e;
        await run(first.id);
      }
      if (!alive.current) return halt();            // left the page while the camera was opening
      setCamera('on');
    } catch (e) { scanner.current = null; setProblem(cameraProblem(e)); setCamera('off'); }
  };
  const stop = async () => { await halt(); setCamera('off'); };
  useEffect(() => { alive.current = true; return () => { alive.current = false; halt(); }; }, []);
  const good = res?.result === 'OK';
  return <main className="wrap stack" style={{ maxWidth: 520 }}><h1>Gate Scanner</h1>
    {loadError && <p className="strip urgent" role="alert">Events could not be loaded: {loadError}. Reload the page to try again.</p>}
    {ready && !loadError && !events.length && <p className="strip">No event is open for scanning. Scanning opens 24 hours before an event starts and closes 24 hours after it ends. The event must be published, and organisers see only events they created.</p>}
    {events.length > 0 && <div className="row"><select aria-label="Event" value={ev} onChange={e => { setEv(e.target.value); setCp(events.find(x => x._id === e.target.value).checkpoints?.[0] || ''); }}>{events.map(e => <option key={e._id} value={e._id}>{e.title}</option>)}</select>
      <select aria-label="Check-in point" value={cp} onChange={e => setCp(e.target.value)}>{event?.checkpoints?.map(c => <option key={c}>{c}</option>)}</select></div>}
    <div id="reader" style={{ width: '100%', borderRadius: 16, overflow: 'hidden', background: '#000', minHeight: on ? 280 : 0 }} />
    <button className={`btn ${on ? 'ghost' : 'brand'}`} onClick={on ? stop : start} disabled={camera === 'starting' || (!on && !event)}>{on ? 'Stop camera' : camera === 'starting' ? 'Opening camera…' : 'Start scanning'}</button>
    {problem && <p className="strip urgent" role="alert" style={{ margin: 0 }}>{problem}</p>}
    {res && <div className={good ? 'scan-ok' : 'scan-bad'} role="alert">
      <h2>{good ? '✓ CHECKED IN' : res.result === 'ALREADY_USED' ? '✕ ALREADY USED' : '✕ ' + (res.result === 'INVALID' ? 'INVALID PASS' : res.result.replace('_', ' '))}</h2>
      {res.name ? <>{res.photoUrl && <img src={res.photoUrl} alt="" width="84" height="84" style={{ borderRadius: '50%', margin: '10px 0', objectFit: 'cover' }} />}<div style={{ fontSize: 24, fontWeight: 700 }}>{res.name}</div><div>{res.usn} · {res.branch}</div>{res.teamName && <div>Team: <b>{res.teamName}</b></div>}</> : <div>{res.reason}</div>}
      {res.result === 'ALREADY_USED' && <div style={{ marginTop: 8 }}>First scan {fmt(res.firstScanAt)} by <b>{res.firstScanBy}</b></div>}
      <button className="btn sm" style={{ marginTop: 14, background: '#fff', color: '#111', borderColor: '#fff' }} onClick={() => setRes(null)}>Next</button></div>}
    <div><h3>Checkpoint log</h3>{log.map((l, i) => <div key={i} className="row between" style={{ padding: '6px 0', borderBottom: '1px solid var(--line)' }}><span>{l.name || 'Unknown'}</span><span className={`badge ${l.result === 'OK' ? 'ok' : 'warn'}`}>{l.result}</span></div>)}</div></main>;
}

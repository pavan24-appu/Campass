import { useEffect, useRef, useState } from 'react';
import { Html5Qrcode } from 'html5-qrcode';
import { api } from '../api';
import { fmt } from '../components/Common';
// Mobile-first volunteer scanner. GREEN = first scan, RED = duplicate/forged.
export default function Scanner() {
  const [events, setEvents] = useState([]); const [ev, setEv] = useState(''); const [cp, setCp] = useState(''); const [res, setRes] = useState(null); const [on, setOn] = useState(false); const [log, setLog] = useState([]);
  const lock = useRef(false); const scanner = useRef(null); const cfg = useRef({});
  useEffect(() => { api.scannerEvents().then(r => { setEvents(r.events); if (r.events[0]) { setEv(r.events[0]._id); setCp(r.events[0].checkpoints[0]); } }); }, []);
  const event = events.find(e => e._id === ev); cfg.current = { ev, cp };
  const onScan = async (text) => {
    if (lock.current) return; lock.current = true;
    try { const r = await api.scan({ token: text, checkpoint: cfg.current.cp, eventId: cfg.current.ev }); setRes(r); setLog(l => [{ ...r, t: new Date() }, ...l].slice(0, 20)); navigator.vibrate?.(r.result === 'OK' ? 80 : [200, 80, 200]); }
    catch (e) { setRes({ result: 'INVALID', reason: e.message }); }
    setTimeout(() => { lock.current = false; }, 1800);                  // debounce so one QR doesn't fire repeatedly
  };
  const start = async () => { scanner.current = new Html5Qrcode('reader'); await scanner.current.start({ facingMode: 'environment' }, { fps: 10, qrbox: 240 }, onScan, () => {}); setOn(true); };
  const stop = async () => { await scanner.current?.stop(); setOn(false); };
  useEffect(() => () => { scanner.current?.isScanning && scanner.current.stop(); }, []);
  const good = res?.result === 'OK';
  return <main className="wrap stack" style={{ maxWidth: 520 }}><h1>Gate Scanner</h1>
    <div className="row"><select value={ev} onChange={e => { setEv(e.target.value); setCp(events.find(x => x._id === e.target.value).checkpoints[0]); }}>{events.map(e => <option key={e._id} value={e._id}>{e.title}</option>)}</select>
      <select value={cp} onChange={e => setCp(e.target.value)}>{event?.checkpoints.map(c => <option key={c}>{c}</option>)}</select></div>
    <div id="reader" style={{ width: '100%', borderRadius: 16, overflow: 'hidden', background: '#000', minHeight: on ? 280 : 0 }} />
    <button className={`btn ${on ? 'ghost' : 'brand'}`} onClick={on ? stop : start}>{on ? 'Stop camera' : 'Start scanning'}</button>
    {res && <div className={good ? 'scan-ok' : 'scan-bad'} role="alert">
      <h2>{good ? '✓ CHECKED IN' : res.result === 'ALREADY_USED' ? '✕ ALREADY USED' : '✕ ' + (res.result === 'INVALID' ? 'INVALID PASS' : res.result.replace('_', ' '))}</h2>
      {res.name ? <>{res.photoUrl && <img src={res.photoUrl} alt="" width="84" height="84" style={{ borderRadius: '50%', margin: '10px 0', objectFit: 'cover' }} />}<div style={{ fontSize: 24, fontWeight: 700 }}>{res.name}</div><div>{res.usn} · {res.branch}</div>{res.teamName && <div>Team: <b>{res.teamName}</b></div>}</> : <div>{res.reason}</div>}
      {res.result === 'ALREADY_USED' && <div style={{ marginTop: 8 }}>First scan {fmt(res.firstScanAt)} by <b>{res.firstScanBy}</b></div>}
      <button className="btn sm" style={{ marginTop: 14, background: '#fff', color: '#111', borderColor: '#fff' }} onClick={() => setRes(null)}>Next</button></div>}
    <div><h3>Checkpoint log</h3>{log.map((l, i) => <div key={i} className="row between" style={{ padding: '6px 0', borderBottom: '1px solid var(--line)' }}><span>{l.name || 'Unknown'}</span><span className={`badge ${l.result === 'OK' ? 'ok' : 'warn'}`}>{l.result}</span></div>)}</div></main>;
}

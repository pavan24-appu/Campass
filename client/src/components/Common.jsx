import { useState, useEffect, useRef } from 'react';
import { CloseIcon } from './Icons';
export const Accordion = ({ title, children, defaultOpen = false }) => { const [o, setO] = useState(defaultOpen); return <div className="acc"><button onClick={() => setO(!o)} aria-expanded={o}>{title}<span>{o ? '−' : '+'}</span></button>{o && <div>{children}</div>}</div>; };
// Plays the closing animation, then runs the real close
export function useExit(done, ms = 250) {
  const [leaving, setLeaving] = useState(false); const timer = useRef(null); const latest = useRef(done); latest.current = done;
  useEffect(() => () => clearTimeout(timer.current), []);
  const leave = () => {
    if (timer.current) return;
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    setLeaving(true);
    timer.current = setTimeout(() => { timer.current = null; setLeaving(false); latest.current(); }, still ? 0 : ms);
  };
  return [leaving, leave];
}
// locked: the popup has to be completed, so tapping outside or pressing Esc does nothing
export function Modal({ title, onClose, locked, children }) {
  const [leaving, close] = useExit(onClose);
  const dismiss = locked ? undefined : close;
  useEffect(() => { const h = (e) => { if (e.key === 'Escape') dismiss?.(); }; document.addEventListener('keydown', h); return () => document.removeEventListener('keydown', h); });
  return <div className={`modal-shade ${leaving ? 'leaving' : ''}`} onClick={dismiss}><div className="modal" role="dialog" aria-modal="true" aria-label={title} onClick={e => e.stopPropagation()}><div className="row between" style={{ marginBottom: 12 }}><h3>{title}</h3>{!locked && <button className="icon" onClick={close} aria-label="Close"><CloseIcon /></button>}</div>{children}</div></div>;
}
export function useCountdown(to) {
  const [now, setNow] = useState(Date.now()); useEffect(() => { const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t); }, []);
  const ms = Math.max(0, new Date(to) - now); return { ms, d: Math.floor(ms / 864e5), h: Math.floor(ms / 36e5) % 24, m: Math.floor(ms / 6e4) % 60, s: Math.floor(ms / 1e3) % 60 };
}
export const Countdown = ({ to, compact }) => { const { d, h, m, s, ms } = useCountdown(to); if (!ms) return <span>Started</span>; return compact ? <span>{d}d {h}h {m}m</span> : <div className="count">{[['d', d], ['h', h], ['m', m], ['s', s]].map(([k, v]) => <div key={k}><b>{String(v).padStart(2, '0')}</b>{k}</div>)}</div>; };
export const fmt = (d) => new Date(d).toLocaleString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
export const price = (f) => (f > 0 ? `₹${f}` : 'Free');
export const ClickAway = ({ onAway, children }) => { useEffect(() => { const h = () => onAway(); document.addEventListener('click', h); return () => document.removeEventListener('click', h); }, [onAway]); return <div onClick={e => e.stopPropagation()} style={{ position: 'relative' }}>{children}</div>; };
export function Toast({ toast, clear }) {
  useEffect(() => { if (!toast) return; const t = setTimeout(clear, toast.ms || 3500); return () => clearTimeout(t); }, [toast, clear]);
  if (!toast) return null;
  return <div className="toast" role="status">{toast.text}{toast.undo && <button onClick={() => { toast.undo(); }}>Undo</button>}</div>;
}

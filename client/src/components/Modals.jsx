import { useState } from 'react';
import { Modal } from './Common';
export function ProfileModal({ fields, onSubmit, onClose, locked }) {
  const [v, setV] = useState({}); const [err, setErr] = useState('');
  const labels = { phoneNumber: ['Mobile number', 'tel', 'Used for payments and gate alerts'], collegeName: ['College name', 'text', ''], usn: ['USN', 'text', 'Your university seat number'] };
  const go = () => { if (fields.includes('phoneNumber') && !/^[6-9]\d{9}$/.test(v.phoneNumber || '')) return setErr('Enter a valid 10-digit mobile number'); if (fields.some(f => !v[f])) return setErr('Fill in every field'); onSubmit(v); };
  return <Modal title="One last detail" onClose={onClose} locked={locked}><p className="muted">Saved to your Student Passport – you won't be asked again.</p>
    {fields.filter(f => labels[f]).map(f => <div className="field" key={f}><label>{labels[f][0]}</label><input type={labels[f][1]} inputMode={f === 'phoneNumber' ? 'numeric' : undefined} maxLength={f === 'phoneNumber' ? 10 : 120} onChange={e => setV({ ...v, [f]: f === 'usn' ? e.target.value.toUpperCase().trim() : e.target.value })} /><span className="muted" style={{ fontSize: 12 }}>{labels[f][2]}</span></div>)}
    {err && <p style={{ color: 'var(--bad)' }}>{err}</p>}<button className="btn brand" style={{ width: '100%' }} onClick={go}>Save & continue</button></Modal>;
}
export function QuestionsModal({ questions, onSubmit, onClose }) {
  const [a, setA] = useState({});
  return <Modal title="Quick questions" onClose={onClose}>{questions.map(q => <div className="field" key={q.key}><label>{q.label}</label>
    {q.type === 'boolean' ? <div className="chips">{['Yes', 'No'].map(o => <button key={o} className={`chip ${a[q.key] === (o === 'Yes') ? 'on' : ''}`} onClick={() => setA({ ...a, [q.key]: o === 'Yes' })}>{o}</button>)}</div>
      : q.type === 'select' ? <select onChange={e => setA({ ...a, [q.key]: e.target.value })}><option value="">Select…</option>{q.options?.map(o => <option key={o}>{o}</option>)}</select> : <input onChange={e => setA({ ...a, [q.key]: e.target.value })} />}</div>)}
    <button className="btn brand" style={{ width: '100%' }} disabled={questions.some(q => a[q.key] === undefined || a[q.key] === '')} onClick={() => onSubmit(a)}>Register</button></Modal>;
}

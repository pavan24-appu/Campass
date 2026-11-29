import { useState } from 'react';

// datetime-local inputs use the browser's own time zone; the server stores UTC
const toLocal = (d) => (d ? new Date(new Date(d) - new Date(d).getTimezoneOffset() * 60000).toISOString().slice(0, 16) : '');
const toISO = (v) => (v ? new Date(v).toISOString() : undefined);
const list = (v) => v.split(',').map(x => x.trim()).filter(Boolean);
const text = (v) => v?.trim() || undefined;

const initial = (e = {}) => ({
  title: e.title || '', description: e.description || '', clubName: e.clubName || '', type: e.type || 'SOLO', venue: e.venue || '',
  startTime: toLocal(e.startTime), endTime: toLocal(e.endTime), capacity: e.capacity ?? 100, fee: e.fee ?? 0,
  upiId: e.upiId || '', upiName: e.upiName || '', posterUrl: e.posterUrl || '', rulebookUrl: e.rulebookUrl || '',
  minTeamSize: e.type && e.type !== 'SOLO' ? e.minTeamSize : 2, maxTeamSize: e.type && e.type !== 'SOLO' ? e.maxTeamSize : 4,
  leaderPay: e.paymentModes?.length ? e.paymentModes.includes('LEADER_PAY') : true, splitPay: e.paymentModes?.includes('SPLIT_PAY') || false,
  checkpoints: (e.checkpoints?.length ? e.checkpoints : ['Main Gate']).join(', '),
  coordName: e.coordinator?.name || '', coordPhone: e.coordinator?.phone || '', coordEmail: e.coordinator?.email || '',
  googleSheetId: e.googleSheetId || '', prizePool: e.hackathon?.prizePool ?? '', tracks: (e.hackathon?.tracks || []).join(', '),
  questions: (e.customQuestions || []).map(q => ({ key: q.key, label: q.label, type: q.type || 'text', options: (q.options || []).join(', '), required: !!q.required })),
  coupons: (e.promoCodes || []).map(p => ({ code: p.code, kind: p.flatOff ? 'flat' : 'percent', value: p.flatOff || p.percentOff || '', maxUses: p.maxUses || '', validTill: p.validTill ? toLocal(p.validTill).slice(0, 10) : '' })),
});

function toBody(f, original) {
  const team = f.type !== 'SOLO'; const fee = Number(f.fee || 0);
  const body = {
    title: f.title.trim(), type: f.type, venue: f.venue.trim(), startTime: toISO(f.startTime), endTime: toISO(f.endTime),
    capacity: Number(f.capacity), fee, description: text(f.description), clubName: text(f.clubName), posterUrl: text(f.posterUrl), rulebookUrl: text(f.rulebookUrl),
    upiId: fee > 0 ? text(f.upiId) : undefined, upiName: fee > 0 ? text(f.upiName) : undefined,
    minTeamSize: team ? Number(f.minTeamSize) : 1, maxTeamSize: team ? Number(f.maxTeamSize) : 1,
    paymentModes: team && fee > 0 ? [f.leaderPay && 'LEADER_PAY', f.splitPay && 'SPLIT_PAY'].filter(Boolean) : [],
    checkpoints: list(f.checkpoints).length ? list(f.checkpoints) : ['Main Gate'],
    coordinator: text(f.coordName) ? { name: f.coordName.trim(), phone: text(f.coordPhone), email: text(f.coordEmail) } : undefined,
    googleSheetId: text(f.googleSheetId),
    customQuestions: f.questions.filter(q => q.label.trim()).map(q => ({ key: q.key, label: q.label.trim(), type: q.type, required: q.required, ...(q.type === 'select' && { options: list(q.options) }) })),
    promoCodes: f.coupons.filter(c => c.code.trim() && Number(c.value) > 0).map(c => ({
      code: c.code.trim().toUpperCase(), [c.kind === 'flat' ? 'flatOff' : 'percentOff']: Number(c.value),
      ...(c.maxUses && { maxUses: Number(c.maxUses) }), ...(c.validTill && { validTill: toISO(`${c.validTill}T23:59:00`) }),
    })),
  };
  if (f.type === 'HACKATHON') body.hackathon = { ...(original?.hackathon || {}), prizePool: f.prizePool === '' ? undefined : Number(f.prizePool), tracks: list(f.tracks) };
  return body;
}

function problem(f) {
  if (f.title.trim().length < 3) return 'Enter a title (at least 3 characters)';
  if (f.venue.trim().length < 2) return 'Enter the venue';
  if (!f.startTime || !f.endTime) return 'Choose the start and end time';
  if (new Date(f.endTime) <= new Date(f.startTime)) return 'End time must be after start time';
  if (!(Number.isInteger(Number(f.capacity)) && Number(f.capacity) >= 1)) return 'Seats must be 1 or more';
  if (Number(f.fee) < 0) return 'Fee cannot be negative';
  if (f.type !== 'SOLO') {
    if (Number(f.minTeamSize) < 1 || Number(f.maxTeamSize) < Number(f.minTeamSize)) return 'Check the team sizes';
    if (Number(f.fee) > 0 && !f.leaderPay && !f.splitPay) return 'Choose who pays';
  }
  if (f.questions.some(q => q.label.trim() && q.type === 'select' && !list(q.options).length)) return 'Add choices for every dropdown question';
  return '';
}

const Field = ({ label, hint, children }) => <div className="field"><label>{label}</label>{children}{hint && <span className="muted" style={{ fontSize: 12 }}>{hint}</span>}</div>;
const check = { width: 'auto' };

export default function EventForm({ event, busy, onSave, onCancel }) {
  const [f, setF] = useState(() => initial(event || undefined)); const [err, setErr] = useState('');
  const set = (k) => (e) => setF({ ...f, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value });
  const row = (k, i, patch) => setF({ ...f, [k]: f[k].map((x, j) => (j === i ? { ...x, ...patch } : x)) });
  const drop = (k, i) => setF({ ...f, [k]: f[k].filter((_, j) => j !== i) });
  const live = event?.approvalStatus === 'APPROVED';
  const save = (publish) => { const p = problem(f); setErr(p); if (!p) onSave({ ...toBody(f, event), publish }); };
  const team = f.type !== 'SOLO'; const paid = Number(f.fee) > 0;
  const input = (k, props = {}) => <input value={f[k]} onChange={set(k)} {...props} />;

  return <div className="card">
    <h2 style={{ marginBottom: 14 }}>{event ? 'Edit event' : 'Create event'}</h2>
    <Field label="Title">{input('title', { maxLength: 120 })}</Field>
    <Field label="Description"><textarea rows={4} maxLength={4000} value={f.description} onChange={set('description')} /></Field>
    <div className="grid">
      <Field label="Event type"><select value={f.type} onChange={set('type')}><option value="SOLO">Solo / Workshop</option><option value="TEAM">Team competition</option><option value="HACKATHON">Hackathon</option></select></Field>
      <Field label="Club name">{input('clubName', { maxLength: 80 })}</Field>
      <Field label="Venue">{input('venue')}</Field>
      <Field label="Starts">{input('startTime', { type: 'datetime-local' })}</Field>
      <Field label="Ends">{input('endTime', { type: 'datetime-local' })}</Field>
      <Field label={team ? 'Team slots' : 'Seats'}>{input('capacity', { type: 'number', min: 1 })}</Field>
      <Field label="Fee in ₹" hint="0 means free">{input('fee', { type: 'number', min: 0 })}</Field>
      {team && <><Field label="Smallest team">{input('minTeamSize', { type: 'number', min: 1 })}</Field><Field label="Largest team">{input('maxTeamSize', { type: 'number', min: 1 })}</Field></>}
    </div>
    {paid && <div className="grid">
      <Field label="UPI ID for this event" hint="Leave empty to use the server's UPI ID">{input('upiId', { placeholder: 'club@okbank' })}</Field>
      <Field label="Payee name">{input('upiName', { maxLength: 50 })}</Field>
    </div>}
    {paid && team && <Field label="Who pays?"><label className="row"><input type="checkbox" style={check} checked={f.leaderPay} onChange={set('leaderPay')} /> Leader pays the fee for the whole team</label><label className="row"><input type="checkbox" style={check} checked={f.splitPay} onChange={set('splitPay')} /> Each member pays the fee</label></Field>}
    {f.type === 'HACKATHON' && <div className="grid"><Field label="Prize pool in ₹">{input('prizePool', { type: 'number', min: 0 })}</Field><Field label="Tracks" hint="Separate with commas">{input('tracks', { placeholder: 'AI/ML, FinTech' })}</Field></div>}

    <h3 style={{ margin: '12px 0 8px' }}>Optional details</h3>
    <div className="grid">
      <Field label="Poster image link">{input('posterUrl', { type: 'url', placeholder: 'https://…' })}</Field>
      <Field label="Rulebook link">{input('rulebookUrl', { type: 'url', placeholder: 'https://…' })}</Field>
      <Field label="Check-in points" hint="Separate with commas">{input('checkpoints')}</Field>
      <Field label="Coordinator name">{input('coordName')}</Field>
      <Field label="Coordinator phone">{input('coordPhone')}</Field>
      <Field label="Coordinator email">{input('coordEmail', { type: 'email' })}</Field>
      <Field label="Google Sheet ID" hint="Only if you set up Sheets">{input('googleSheetId')}</Field>
    </div>

    <h3 style={{ margin: '12px 0 8px' }}>Registration questions</h3>
    {f.questions.map((q, i) => <div className="card" key={q.key} style={{ marginBottom: 8 }}><div className="row wrapflex">
      <input className="grow" style={{ minWidth: 180 }} placeholder="Question" value={q.label} onChange={e => row('questions', i, { label: e.target.value })} />
      <select style={{ width: 'auto' }} value={q.type} onChange={e => row('questions', i, { type: e.target.value })}><option value="text">Text answer</option><option value="boolean">Yes / No</option><option value="select">Dropdown</option></select>
      <label className="row"><input type="checkbox" style={check} checked={q.required} onChange={e => row('questions', i, { required: e.target.checked })} /> Required</label>
      <button type="button" className="btn ghost sm" onClick={() => drop('questions', i)}>Remove</button></div>
      {q.type === 'select' && <input style={{ marginTop: 8 }} placeholder="Choices, separated by commas" value={q.options} onChange={e => row('questions', i, { options: e.target.value })} />}</div>)}
    <button type="button" className="btn ghost sm" onClick={() => setF({ ...f, questions: [...f.questions, { key: `q${Date.now().toString(36)}`, label: '', type: 'text', options: '', required: false }] })}>+ Add question</button>

    {paid && <><h3 style={{ margin: '16px 0 8px' }}>Coupon codes</h3>
      {f.coupons.map((c, i) => <div className="row wrapflex" key={i} style={{ marginBottom: 8 }}>
        <input style={{ width: 140 }} placeholder="CODE" value={c.code} onChange={e => row('coupons', i, { code: e.target.value.toUpperCase() })} />
        <input style={{ width: 100 }} type="number" min="1" placeholder="Discount" value={c.value} onChange={e => row('coupons', i, { value: e.target.value })} />
        <select style={{ width: 'auto' }} value={c.kind} onChange={e => row('coupons', i, { kind: e.target.value })}><option value="percent">% off</option><option value="flat">₹ off</option></select>
        <input style={{ width: 110 }} type="number" min="1" placeholder="Max uses" value={c.maxUses} onChange={e => row('coupons', i, { maxUses: e.target.value })} />
        <input style={{ width: 170 }} type="date" aria-label="Valid until" value={c.validTill} onChange={e => row('coupons', i, { validTill: e.target.value })} />
        <button type="button" className="btn ghost sm" onClick={() => drop('coupons', i)}>Remove</button></div>)}
      <div><button type="button" className="btn ghost sm" onClick={() => setF({ ...f, coupons: [...f.coupons, { code: '', kind: 'percent', value: '', maxUses: '', validTill: '' }] })}>+ Add coupon</button></div></>}

    {err && <p style={{ color: 'var(--bad)' }} role="alert">{err}</p>}
    <div className="row wrapflex" style={{ marginTop: 18 }}>
      {live ? <button className="btn brand" disabled={busy} onClick={() => save(false)}>Save changes</button>
        : <><button className="btn brand" disabled={busy} onClick={() => save(true)}>Save and publish</button><button className="btn ghost" disabled={busy} onClick={() => save(false)}>Save as draft</button></>}
      <button className="btn ghost" disabled={busy} onClick={onCancel}>Cancel</button>
    </div>
  </div>;
}

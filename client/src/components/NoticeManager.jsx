import { useEffect, useState } from 'react';
import { api } from '../api';
import { useApp } from '../context/AppContext';
import { fmt, Modal } from './Common';
import { matches } from '../utils';

// Admin: post, edit, hide and delete notifications
export default function NoticeManager() {
  const { notify } = useApp();
  const [list, setList] = useState(null); const [message, setMessage] = useState(''); const [urgent, setUrgent] = useState(false);
  const [q, setQ] = useState(''); const [show, setShow] = useState('ALL'); const [editing, setEditing] = useState(null); const [removing, setRemoving] = useState(null); const [busy, setBusy] = useState(false);
  const fail = (e) => notify({ text: e.message, ms: 6000 });
  const load = () => api.notices().then(r => setList(r.announcements)).catch(e => { setList(l => l || []); fail(e); });
  useEffect(() => { load(); }, []);
  const run = async (fn, done) => { setBusy(true); let ok = false; try { await fn(); ok = true; notify({ text: done }); } catch (e) { fail(e); } await load(); setBusy(false); return ok; };

  const shown = (list || []).filter(n => (show === 'ALL' || (show === 'URGENT' ? n.urgent : show === 'HIDDEN' ? n.hidden : !n.hidden)) && matches(q, n.message, n.event, n.author));
  return <section className="stack" style={{ padding: 0, gap: 14 }}>
    <div className="card"><div className="field"><label htmlFor="new-notice">New notification to all students</label><textarea id="new-notice" rows={3} maxLength={600} value={message} onChange={e => setMessage(e.target.value)} /></div>
      <label className="row" style={{ marginBottom: 10 }}><input type="checkbox" style={{ width: 'auto' }} checked={urgent} onChange={e => setUrgent(e.target.checked)} /> Mark urgent</label>
      <button className="btn brand" disabled={busy || message.trim().length < 3} onClick={async () => { if (await run(() => api.announce({ message: message.trim(), urgent }), 'Notification posted')) { setMessage(''); setUrgent(false); } }}>Post notification</button></div>
    <div className="row wrapflex"><input className="grow" style={{ minWidth: 200 }} aria-label="Search notifications" placeholder="Search notifications" value={q} onChange={e => setQ(e.target.value)} />
      <select aria-label="Show" style={{ width: 'auto' }} value={show} onChange={e => setShow(e.target.value)}><option value="ALL">All</option><option value="VISIBLE">Visible</option><option value="HIDDEN">Hidden</option><option value="URGENT">Urgent</option></select></div>
    {!list && <p className="muted">Loading notifications…</p>}
    {list && !shown.length && <p className="muted">{list.length ? 'No notifications match.' : 'No notifications yet. Post one above.'}</p>}
    {shown.map(n => <div key={n._id} className={`card ${n.hidden ? 'lock' : ''}`}>
      <div className="row wrapflex"><span className="badge">{n.scope === 'GLOBAL' ? 'All students' : n.event || 'Event'}</span>{n.urgent && <span className="badge warn">Urgent</span>}{n.hidden && <span className="badge">Hidden</span>}</div>
      <p style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{n.message}</p>
      <div className="muted" style={{ fontSize: 13 }}>Posted {fmt(n.createdAt)}{n.author ? ` by ${n.author}` : ''}{n.editedAt ? `, edited ${fmt(n.editedAt)}` : ''}</div>
      <div className="row wrapflex" style={{ marginTop: 10 }}>
        <button className="btn sm" disabled={busy} onClick={() => setEditing({ ...n })}>Edit</button>
        <button className="btn ghost sm" disabled={busy} onClick={() => run(() => api.updateNotice(n._id, { hidden: !n.hidden }), n.hidden ? 'Students can see it again' : 'Hidden from students')}>{n.hidden ? 'Show' : 'Hide'}</button>
        <button className="btn ghost sm" disabled={busy} onClick={() => setRemoving(n)}>Delete</button></div>
    </div>)}
    {editing && <Modal title="Edit notification" onClose={() => setEditing(null)}>
      <div className="field"><label htmlFor="edit-notice">Message</label><textarea id="edit-notice" rows={5} maxLength={600} value={editing.message} onChange={e => setEditing({ ...editing, message: e.target.value })} /></div>
      <label className="row" style={{ marginBottom: 12 }}><input type="checkbox" style={{ width: 'auto' }} checked={editing.urgent} onChange={e => setEditing({ ...editing, urgent: e.target.checked })} /> Mark urgent</label>
      {editing.scope === 'EVENT' && <p className="muted" style={{ fontSize: 13 }}>Changes show in the app. An email that was already sent stays as it was.</p>}
      <button className="btn brand" style={{ width: '100%' }} disabled={busy || editing.message.trim().length < 3} onClick={async () => { if (await run(() => api.updateNotice(editing._id, { message: editing.message.trim(), urgent: editing.urgent }), 'Changes saved')) setEditing(null); }}>Save changes</button></Modal>}
    {removing && <Modal title="Delete notification?" onClose={() => setRemoving(null)}>
      <p style={{ overflowWrap: 'anywhere' }}>{removing.message}</p><p className="muted">It disappears for everyone and cannot be restored. To remove it for now, use Hide.</p>
      <button className="btn" style={{ width: '100%', background: '#b0231b', color: '#fff' }} disabled={busy} onClick={async () => { if (await run(() => api.deleteNotice(removing._id), 'Notification deleted')) setRemoving(null); }}>Delete notification</button></Modal>}
  </section>;
}

import { useState, useCallback } from 'react';
import { api, ApiError } from '../api';
import { useApp } from '../context/AppContext';
import { useCheckout } from './useCheckout';
// One-tap flow with smart-diff modals + 5s undo for free events.
export function useRegister(onChange) {
  const { notify, setUser } = useApp(); const pay = useCheckout();
  const [modal, setModal] = useState(null);          // { kind:'profile'|'questions', fields|questions, event, answers }
  const [busy, setBusy] = useState(false);
  const run = useCallback(async (event, customAnswers, couponCode) => {
    setBusy(true);
    try {
      const r = await api.oneTap({ eventId: event._id, customAnswers, couponCode });
      if (r.waitlistPosition) notify({ text: `Waitlisted – you're #${r.waitlistPosition}` });
      else if (r.requiresPayment || (r.already && r.registration.status === 'PENDING_PAYMENT')) pay.start(r.registration._id, couponCode, onChange);
      else if (r.already) notify({ text: 'You are already registered' });
      else notify({ text: 'Registered!', undo: async () => { await api.undo(r.registration._id); notify({ text: 'Registration undone' }); onChange?.(); }, ms: 5000 });
      onChange?.();
    } catch (e) {
      if (e instanceof ApiError && e.status === 422 && e.body.code === 'PROFILE_INCOMPLETE') setModal({ kind: 'profile', fields: e.body.missing, event, customAnswers, couponCode });
      else if (e instanceof ApiError && e.status === 422 && e.body.code === 'QUESTIONS_REQUIRED') setModal({ kind: 'questions', questions: e.body.questions, event, couponCode });
      else notify({ text: e.message });
    } finally { setBusy(false); }
  }, [notify, onChange, pay]);
  const submitProfile = async (vals) => { const r = await api.onboard(vals); setUser(r.user); const m = modal; setModal(null); run(m.event, m.customAnswers, m.couponCode); };   // save permanently, auto-resume
  const submitAnswers = (answers) => { const m = modal; setModal(null); run(m.event, answers, m.couponCode); };
  return { register: (e, c) => run(e, {}, c), busy, modal, closeModal: () => setModal(null), submitProfile, submitAnswers };
}

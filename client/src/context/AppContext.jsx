import { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { api, setToken, MOCK } from '../api';
const Ctx = createContext(null); export const useApp = () => useContext(Ctx);
export function AppProvider({ children }) {
  const [user, setUser] = useState(null); const [loading, setLoading] = useState(true);
  const [theme, setTheme] = useState(localStorage.getItem('campass_theme') || 'light');
  const [view, setView] = useState(localStorage.getItem('campass_view') || 'STUDENT');     // Role Switcher: STUDENT vs STAFF view
  const [toast, setToast] = useState(null);
  const [paying, setPaying] = useState(null);             // { registrationId, couponCode, onDone }
  useEffect(() => { document.documentElement.dataset.theme = theme; localStorage.setItem('campass_theme', theme); }, [theme]);
  useEffect(() => { localStorage.setItem('campass_view', view); }, [view]);
  const refresh = useCallback(async () => { try { const r = await api.me(); setUser(r.user); } catch { setUser(null); } setLoading(false); }, []);
  useEffect(() => { refresh(); }, [refresh]);
  const signOut = () => { setToken(null); setUser(null); setPaying(null); localStorage.removeItem('campass_passes_v1'); };
  const notify = (t) => setToast(t);
  const staff = user && ['ORGANIZER', 'VOLUNTEER', 'ADMIN'].includes(user.role);
  const effectiveRole = view === 'STUDENT' ? 'STUDENT' : user?.role;
  return <Ctx.Provider value={{ user, setUser, loading, theme, setTheme, view, setView, staff, effectiveRole, signOut, refresh, toast, notify, paying, setPaying, MOCK }}>{children}</Ctx.Provider>;
}

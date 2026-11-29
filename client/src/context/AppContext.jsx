import { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { flushSync } from 'react-dom';
import { api, setToken, MOCK } from '../api';
const Ctx = createContext(null); export const useApp = () => useContext(Ctx);
export function AppProvider({ children }) {
  const [user, setUser] = useState(null); const [loading, setLoading] = useState(true);
  const [theme, applyTheme] = useState(localStorage.getItem('campass_theme') || 'light');
  const [view, setView] = useState(localStorage.getItem('campass_view') || 'STUDENT');     // Role Switcher: STUDENT vs STAFF view
  const [toast, setToast] = useState(null);
  const [paying, setPaying] = useState(null);             // { registrationId, couponCode, onDone }
  useEffect(() => { document.documentElement.dataset.theme = theme; localStorage.setItem('campass_theme', theme);
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme === 'dark' ? '#071127' : '#eaf1fb');   // phone status bar
  }, [theme]);
  const setTheme = (t) => {   // cross-fade between light and dark where the browser can
    if (!document.startViewTransition) return applyTheme(t);
    document.startViewTransition(() => { document.documentElement.dataset.theme = t; flushSync(() => applyTheme(t)); });
  };
  useEffect(() => { localStorage.setItem('campass_view', view); }, [view]);
  const refresh = useCallback(async () => { try { const r = await api.me(); setUser(r.user); } catch { setUser(null); } setLoading(false); }, []);
  useEffect(() => { refresh(); }, [refresh]);
  const signOut = () => { setToken(null); setUser(null); setPaying(null); localStorage.removeItem('campass_passes_v1'); };
  const notify = (t) => setToast(t);
  const staff = user && ['ORGANIZER', 'VOLUNTEER', 'ADMIN'].includes(user.role);
  const effectiveRole = view === 'STUDENT' ? 'STUDENT' : user?.role;
  return <Ctx.Provider value={{ user, setUser, loading, theme, setTheme, view, setView, staff, effectiveRole, signOut, refresh, toast, notify, paying, setPaying, MOCK }}>{children}</Ctx.Provider>;
}

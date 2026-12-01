import React, { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { session, setUnauthorizedHandler, onConnectionChange, connection, post } from './api.js';
import { ToastProvider, ErrorBoundary, Loader, Btn, cls, useToast } from './ui.jsx';
import Login from './pages/Login.jsx';
import Landing from './pages/Landing.jsx';
import Dashboard from './pages/Dashboard.jsx';
import Students from './pages/Students.jsx';
import Academics from './pages/Academics.jsx';
import Timetable from './pages/Timetable.jsx';
import Attendance from './pages/Attendance.jsx';
import Courses from './pages/Courses.jsx';
import Exams from './pages/Exams.jsx';
import Evaluation from './pages/Evaluation.jsx';
import Results from './pages/Results.jsx';
import Fees from './pages/Fees.jsx';
import Campus from './pages/Campus.jsx';
import Placements from './pages/Placements.jsx';
import Analytics from './pages/Analytics.jsx';
import AIStudio from './pages/AIStudio.jsx';
import { Notices, Admin, Profile } from './pages/Misc.jsx';
import AskDrawer from './components/AskDrawer.jsx';
import './styles.css';

import { AuthCtx, RouterCtx, useAuth, useRouter, Link, ROLE_LABEL } from './ctx.jsx';

const ALL_STAFF = ['admin', 'principal'];
export const NAV = [
  { path: '/', label: 'Dashboard', icon: '◧', roles: '*', comp: Dashboard },
  { group: 'Core' },
  { path: '/students', label: 'Students', icon: '👥', roles: [...ALL_STAFF, 'hod', 'faculty', 'examcell', 'accounts'], comp: Students },
  { path: '/academics', label: 'Academics', icon: '🏛', roles: [...ALL_STAFF, 'hod', 'faculty', 'student'], comp: Academics },
  { path: '/timetable', label: 'Timetable', icon: '🗓', roles: [...ALL_STAFF, 'hod', 'faculty', 'student', 'parent'], comp: Timetable },
  { path: '/attendance', label: 'Attendance', icon: '✔', roles: [...ALL_STAFF, 'hod', 'faculty', 'student', 'parent'], comp: Attendance },
  { path: '/courses', label: 'Courses & Assignments', icon: '📚', roles: [...ALL_STAFF, 'hod', 'faculty', 'student'], comp: Courses },
  { group: 'Examinations' },
  { path: '/exams', label: 'Examinations', icon: '📝', roles: [...ALL_STAFF, 'examcell', 'hod', 'accounts', 'student', 'parent'], comp: Exams },
  { path: '/evaluation', label: 'Evaluation', icon: '✎', roles: [...ALL_STAFF, 'examcell', 'hod', 'faculty'], comp: Evaluation },
  { path: '/results', label: 'Results', icon: '🎓', roles: [...ALL_STAFF, 'examcell', 'hod', 'student', 'parent'], comp: Results },
  { group: 'Finance & Campus' },
  { path: '/fees', label: 'Finance & Fees', icon: '₹', roles: [...ALL_STAFF, 'accounts', 'student', 'parent'], comp: Fees },
  { path: '/campus', label: 'Hostel & Transport', icon: '🚌', roles: [...ALL_STAFF, 'warden', 'student', 'parent'], comp: Campus },
  { path: '/placements', label: 'Placements', icon: '💼', roles: [...ALL_STAFF, 'tpo', 'hod', 'student'], comp: Placements },
  { group: 'Intelligence' },
  { path: '/analytics', label: 'Analytics & Reports', icon: '📊', roles: [...ALL_STAFF, 'hod', 'examcell', 'accounts'], comp: Analytics },
  { path: '/ai', label: 'AI Studio', icon: '✦', roles: [...ALL_STAFF, 'hod', 'faculty', 'student'], comp: AIStudio },
  { group: 'General' },
  { path: '/notices', label: 'Notices', icon: '📣', roles: '*', comp: Notices },
  { path: '/admin', label: 'System & Users', icon: '⚙', roles: ['admin'], comp: Admin },
  { path: '/profile', label: 'My Account', icon: '👤', roles: '*', comp: Profile },
];
export const can = (item, role) => item.roles === '*' || item.roles?.includes(role);

function Shell() {
  const { user, tenant, logout } = useAuth();
  const { path, go } = useRouter();
  const [net, setNet] = useState({ ...connection });
  const [menu, setMenu] = useState(false);
  const [ask, setAsk] = useState(false);
  useEffect(() => onConnectionChange(setNet), []);
  const items = NAV.filter((n) => n.group || can(n, user.role));
  const visible = items.filter((n, i) => !n.group || (items[i + 1] && !items[i + 1].group));
  const route = NAV.find((n) => n.path && (n.path === '/' ? path === '/' : path.startsWith(n.path)));
  const allowed = route && can(route, user.role);
  const Page = allowed ? route.comp : null;
  useEffect(() => { setMenu(false); window.scrollTo(0, 0); }, [path]);

  return (
    <div className={cls('shell', menu && 'menu-open')}>
      <aside className="side">
        <div className="brand"><img className="brand-logo" src="/mrv-logo.png" alt="MRV" /><div><b>Qampus</b><small>Malla Reddy Vishwavidyapeeth</small></div></div>
        <nav>
          {visible.map((n, i) => n.group ? <div key={i} className="nav-g">{n.group}</div> : (
            <Link key={n.path} to={n.path} className={cls('nav-i', route?.path === n.path && 'on')}><span className="ic">{n.icon}</span>{n.label}</Link>
          ))}
        </nav>
        <div className="side-f">{tenant.academicYear} · {tenant.semesterType} Sem</div>
      </aside>
      <div className="main">
        <header className="top">
          <button className="hamb" onClick={() => setMenu((m) => !m)} aria-label="Menu">☰</button>
          <div className="top-t">{route?.label || 'Not found'}</div>
          <div className="row gap">
            {['admin', 'principal', 'hod', 'faculty', 'examcell', 'accounts', 'student', 'parent'].includes(user.role) && <Btn kind="ai" small onClick={() => setAsk(true)}>✦ Ask Qampus</Btn>}
            <div className="me" onClick={() => go('/profile')}><div className="av">{user.name.replace(/^(Dr\.|Prof\.)\s*/, '').split(' ').map((x) => x[0]).slice(0, 2).join('')}</div><div className="me-t"><b>{user.name.split('(')[0]}</b><small>{ROLE_LABEL[user.role]}</small></div></div>
            <Btn kind="ghost" small onClick={logout}>Sign out</Btn>
          </div>
        </header>
        {!net.online && <div className="offline">⚠ {net.lastError || 'Connection lost'} — showing saved data where available. We'll reconnect automatically.</div>}
        {user.mustChangePassword && <div className="stale">You are using the initial password issued by MRV. Please set your own in <Link to="/profile">My Account</Link>.</div>}
        <main className="content">
          <ErrorBoundary key={path}>
            {Page ? <Page /> : <div className="error-box"><b>{route ? 'You do not have access to this page.' : 'Page not found.'}</b> <Link to="/">Go to dashboard</Link></div>}
          </ErrorBoundary>
        </main>
      </div>
      <div className="scrim" onClick={() => setMenu(false)} />
      {ask && <AskDrawer onClose={() => setAsk(false)} />}
    </div>
  );
}

function App() {
  const [s, setS] = useState(session.get());
  const [path, setPath] = useState(window.location.pathname);
  const [notice, setNotice] = useState('');
  useEffect(() => { const f = () => setPath(window.location.pathname); window.addEventListener('popstate', f); return () => window.removeEventListener('popstate', f); }, []);
  const go = (to) => { if (to !== window.location.pathname) window.history.pushState({}, '', to); setPath(to.split('?')[0]); };
  const logout = (msg) => { session.clear(); setS(null); setNotice(typeof msg === 'string' ? msg : ''); go('/login'); };
  useEffect(() => { setUnauthorizedHandler((msg) => logout(msg || 'Your session expired. Please sign in again.')); }, []);
  const login = (data) => { session.set(data); setS(data); setNotice(''); };
  const refreshUser = (patch) => { const n = { ...s, user: { ...s.user, ...patch } }; session.set(n); setS(n); };

  return (
    <RouterCtx.Provider value={{ path, go }}>
      <AuthCtx.Provider value={{ ...(s || {}), login, logout, refreshUser }}>
        <ToastProvider>
          <ErrorBoundary>{s?.token ? <Shell /> : path === '/login' ? <Login notice={notice} /> : <Landing />}</ErrorBoundary>
        </ToastProvider>
      </AuthCtx.Provider>
    </RouterCtx.Provider>
  );
}

createRoot(document.getElementById('root')).render(<App />);

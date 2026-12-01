import React, { useEffect, useState } from 'react';
import { post, get } from '../api.js';
import { useAuth } from '../ctx.jsx';
import { Btn, Field, Input, Select, cls } from '../ui.jsx';

const DEMO = {
  SOE: [
    ['Administrator', 'admin'], ['Principal / Dean', 'principal'], ['HOD (CSE)', 'hod.cse'], ['Faculty', 'fac.cse1'],
    ['Exam Cell', 'examcell'], ['Accounts', 'accounts'], ['Warden', 'warden'], ['Placement Officer', 'tpo'],
    ['Student (topper)', 'SOE25CS106'], ['Student (hall ticket on hold)', 'SOE25CS101'], ['Student (backlog)', 'SOE24CS201'], ['Student (III yr, placements)', 'SOE24CS204'], ['Parent', 'p.SOE25CS106'],
  ],
  SOM: [['Administrator', 'admin'], ['Principal / Dean', 'principal'], ['HOD (MBA)', 'hod.mba'], ['Faculty', 'fac.mba1'], ['Student', 'SOM26MB104'], ['Parent', 'p.SOM26MB104']],
};

export default function Login({ notice }) {
  const { login } = useAuth();
  const [tenants, setTenants] = useState([{ code: 'SOE', name: 'Aaranya University — School of Engineering' }]);
  const [f, setF] = useState({ tenant: localStorage.getItem('stag:lastTenant') || 'SOE', username: '', password: '' });
  const [mode, setMode] = useState('login');
  const [err, setErr] = useState(notice || '');
  const [info, setInfo] = useState('');
  const [busy, setBusy] = useState(false);
  const [otp, setOtp] = useState({ otp: '', newPassword: '' });

  useEffect(() => { get('/api/tenants').then((r) => setTenants(r.data)).catch(() => setErr('Server is unreachable. Check your connection — you can still try signing in.')); }, []);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });

  async function submit(e, override) {
    e?.preventDefault();
    const body = override || f;
    setBusy(true); setErr(''); setInfo('');
    try {
      const r = await post('/api/auth/login', body);
      try { localStorage.setItem('stag:lastTenant', body.tenant); } catch { /* ignore */ }
      login({ token: r.token, user: r.user, tenant: r.tenant });
    } catch (ex) { setErr(ex.message); }
    finally { setBusy(false); }
  }
  async function forgot(e) {
    e.preventDefault(); setBusy(true); setErr(''); setInfo('');
    try {
      const r = await post('/api/auth/forgot', { tenant: f.tenant, username: f.username });
      setInfo(r.message + (r.demoOtp ? ` Demo OTP: ${r.demoOtp}` : ''));
      setMode('reset');
    } catch (ex) { setErr(ex.message); } finally { setBusy(false); }
  }
  async function reset(e) {
    e.preventDefault(); setBusy(true); setErr('');
    try { const r = await post('/api/auth/reset', { tenant: f.tenant, username: f.username, ...otp }); setInfo(r.message); setMode('login'); setF({ ...f, password: '' }); }
    catch (ex) { setErr(ex.message); } finally { setBusy(false); }
  }

  return (
    <div className="login">
      <div className="login-art">
        <div className="brand big"><div className="logo">S</div><div><b>STAG ERP</b><small>AI-powered Educational ERP</small></div></div>
        <h1>One connected record for every student, class, exam and rupee.</h1>
        <ul className="feat">
          {['Students & admissions', 'Academics & timetable', 'Attendance with QR', 'Exams, seating & hall tickets', 'Evaluation & results', 'Fees & online payments', 'Analytics & AI insights', 'AI study tools & mock interviews'].map((x) => <li key={x}>{x}</li>)}
        </ul>
        <p className="muted">Demo build · sample data is fictional</p>
      </div>
      <div className="login-form">
        <form onSubmit={mode === 'login' ? submit : mode === 'forgot' ? forgot : reset} className="card card-b">
          <h2>{mode === 'login' ? 'Sign in' : mode === 'forgot' ? 'Forgot password' : 'Reset password'}</h2>
          <Field label="Institution"><Select value={f.tenant} onChange={set('tenant')} options={tenants.map((t) => ({ value: t.code, label: `${t.name} (${t.code})` }))} /></Field>
          <Field label="Username / Roll number"><Input value={f.username} onChange={set('username')} autoComplete="username" required placeholder="e.g. SOE25CS101" /></Field>
          {mode === 'login' && <Field label="Password"><Input type="password" value={f.password} onChange={set('password')} autoComplete="current-password" required /></Field>}
          {mode === 'reset' && <>
            <Field label="OTP"><Input value={otp.otp} onChange={(e) => setOtp({ ...otp, otp: e.target.value })} inputMode="numeric" maxLength={6} required /></Field>
            <Field label="New password" hint="8+ characters, one uppercase letter and one number"><Input type="password" value={otp.newPassword} onChange={(e) => setOtp({ ...otp, newPassword: e.target.value })} required /></Field>
          </>}
          {err && <div className="alert err">{err}</div>}
          {info && <div className="alert ok">{info}</div>}
          <Btn type="submit" busy={busy} style={{ width: '100%' }}>{mode === 'login' ? 'Sign in' : mode === 'forgot' ? 'Send OTP' : 'Update password'}</Btn>
          <div className="row between mt">
            {mode === 'login' ? <a href="#" onClick={(e) => { e.preventDefault(); setMode('forgot'); setErr(''); }}>Forgot password?</a> : <a href="#" onClick={(e) => { e.preventDefault(); setMode('login'); setErr(''); }}>Back to sign in</a>}
          </div>
        </form>
        <div className="demo card card-b">
          <div className="row between"><b>Demo logins</b><small className="muted">password <code>Demo@123</code></small></div>
          <div className="chips">
            {(DEMO[f.tenant] || DEMO.SOE).map(([label, u]) => <button key={u} className={cls('chip')} disabled={busy} onClick={() => { setF({ ...f, username: u, password: 'Demo@123' }); submit(null, { tenant: f.tenant, username: u, password: 'Demo@123' }); }}>{label}</button>)}
          </div>
        </div>
      </div>
    </div>
  );
}

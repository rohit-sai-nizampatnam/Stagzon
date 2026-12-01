import React, { useState } from 'react';
import { post } from '../api.js';
import { useAuth, useRouter } from '../ctx.jsx';
import { Btn, Field, Input } from '../ui.jsx';

const TENANT = 'MRV';

export default function Login({ notice }) {
  const { login } = useAuth();
  const { go } = useRouter();
  const [f, setF] = useState({ username: '', password: '' });
  const [mode, setMode] = useState('login');
  const [err, setErr] = useState(notice || '');
  const [info, setInfo] = useState('');
  const [busy, setBusy] = useState(false);
  const [otp, setOtp] = useState({ otp: '', newPassword: '' });
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });

  async function submit(e) {
    e.preventDefault();
    setBusy(true); setErr(''); setInfo('');
    try {
      const r = await post('/api/auth/login', { tenant: TENANT, ...f });
      login({ token: r.token, user: r.user, tenant: r.tenant });
      go('/');
    } catch (ex) { setErr(ex.message); } finally { setBusy(false); }
  }
  async function forgot(e) {
    e.preventDefault(); setBusy(true); setErr(''); setInfo('');
    try {
      const r = await post('/api/auth/forgot', { tenant: TENANT, username: f.username });
      setInfo(r.message + (r.devOtp ? ` (SMS gateway not connected yet — your OTP is ${r.devOtp})` : ''));
      setMode('reset');
    } catch (ex) { setErr(ex.message); } finally { setBusy(false); }
  }
  async function reset(e) {
    e.preventDefault(); setBusy(true); setErr('');
    try { const r = await post('/api/auth/reset', { tenant: TENANT, username: f.username, ...otp }); setInfo(r.message); setMode('login'); setF({ ...f, password: '' }); }
    catch (ex) { setErr(ex.message); } finally { setBusy(false); }
  }

  return (
    <div className="login">
      <div className="login-art">
        <div className="row gap"><img src="/mrv-logo.png" alt="MRV" className="lp-logo" /><div className="brand big"><div><b>Qampus</b><small>Malla Reddy Vishwavidyapeeth · (Deemed to be University), Hyderabad</small></div></div></div>
        <h1>One connected campus for MRV.</h1>
        <ul className="feat">
          {['Students & admissions', 'Academics & timetable', 'Attendance with QR', 'Exams, seating & hall tickets', 'Evaluation & results', 'Fees & online payments', 'Analytics & AI insights', 'AI study tools & interviews'].map((x) => <li key={x}>{x}</li>)}
        </ul>
        <a href="/" className="muted" onClick={(e) => { e.preventDefault(); go('/'); }}>← Back to Qampus home</a>
      </div>
      <div className="login-form">
        <form onSubmit={mode === 'login' ? submit : mode === 'forgot' ? forgot : reset} className="card card-b">
          <h2>{mode === 'login' ? 'Sign in' : mode === 'forgot' ? 'Forgot password' : 'Reset password'}</h2>
          <p className="muted small">Use the Qampus username issued by MRV. Students sign in with their roll number; parents use p.&lt;roll number&gt;.</p>
          <Field label="Username / Roll number"><Input value={f.username} onChange={set('username')} autoComplete="username" required placeholder="e.g. MRV25RSE001" /></Field>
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
            <a href="https://mrvv.edu.in/" target="_blank" rel="noreferrer">mrvv.edu.in ↗</a>
          </div>
        </form>
      </div>
    </div>
  );
}

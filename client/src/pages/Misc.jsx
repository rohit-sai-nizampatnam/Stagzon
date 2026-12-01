import React, { useState } from 'react';
import { useAuth } from '../ctx.jsx';
import { post, put, del } from '../api.js';
import { useApi, State, Card, Badge, Table, Btn, Field, Input, Select, Tabs, Stat, fmtDate, useAction } from '../ui.jsx';

export function Notices() {
  const { user } = useAuth();
  const q = useApi('/api/notices');
  const [f, setF] = useState({ title: '', body: '', audience: 'all' });
  const [run, busy] = useAction();
  const canPost = ['admin', 'principal', 'hod', 'examcell', 'accounts', 'tpo', 'warden'].includes(user.role);
  return (
    <div className="stack">
      {canPost && <Card title="Post a notice"><form className="stack" onSubmit={(e) => { e.preventDefault(); run(() => post('/api/notices', { ...f, audience: [f.audience] }), 'Notice posted').then(() => { setF({ title: '', body: '', audience: 'all' }); q.reload(); }).catch(() => {}); }}>
        <div className="row gap"><Input placeholder="Title" value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} required /><Select value={f.audience} onChange={(e) => setF({ ...f, audience: e.target.value })} options={[{ value: 'all', label: 'Everyone' }, { value: 'student', label: 'Students' }, { value: 'parent', label: 'Parents' }, { value: 'faculty', label: 'Faculty' }, { value: 'hod', label: 'HODs' }]} /></div>
        <textarea className="input" rows={3} placeholder="Message" value={f.body} onChange={(e) => setF({ ...f, body: e.target.value })} required /><div className="row end"><Btn busy={busy}>Post</Btn></div></form></Card>}
      <State q={q} empty="No notices.">{(rows) => rows.map((n) => <Card key={n.id} title={<>{n.pinned && '📌 '}{n.title}</>} actions={<>{n.audience.map((a) => <Badge key={a}>{a}</Badge>)}{user.role === 'admin' && <Btn small kind="ghost" onClick={() => run(() => del(`/api/notices/${n.id}`), 'Deleted').then(q.reload).catch(() => {})}>Delete</Btn>}</>}><p>{n.body}</p><small className="muted">{n.createdBy} · {fmtDate(n.createdAt)}</small></Card>)}</State>
    </div>
  );
}

export function Admin() {
  const [tab, setTab] = useState('health');
  return <div className="stack"><Tabs value={tab} onChange={setTab} tabs={[{ value: 'health', label: 'System health' }, { value: 'users', label: 'Staff users' }, { value: 'audit', label: 'Audit log' }]} />{tab === 'health' && <Health />}{tab === 'users' && <Users />}{tab === 'audit' && <Audit />}</div>;
}

function Health() {
  const q = useApi('/api/admin/system');
  const { logout } = useAuth();
  const [run, busy] = useAction();
  return (
    <State q={q}>{(s) => (<div className="stack">
      <div className="grid4">
        <Stat label="Storage" value={s.storage.mode === 'file' ? 'File (persistent)' : 'Memory only'} tone={s.storage.mode === 'file' ? 'green' : 'red'} sub={s.storage.dataDir} />
        <Stat label="AI provider" value={s.ai.provider === 'bedrock' ? 'Amazon Bedrock' : 'Offline engine'} tone={s.ai.circuitOpen ? 'amber' : 'green'} sub={s.ai.modelId || 'Set AWS_BEARER_TOKEN_BEDROCK to enable'} />
        <Stat label="Node.js" value={s.node} sub={`Uptime ${Math.round(s.uptimeSec / 60)} min`} />
        <Stat label="Users" value={s.users} />
      </div>
      {s.warnings.map((w) => <div key={w} className="alert err">{w}</div>)}
      {s.ai.circuitOpen && <div className="alert err">Bedrock failed repeatedly — AI requests use the offline engine for 2 minutes. Last error: {s.ai.lastError}</div>}
      <Card title="Data files"><Table rows={s.storage.tenants} columns={[{ key: 'code', label: 'Institution' }, { key: 'sizeKb', label: 'Size (KB)', num: true }, { key: 'dirty', label: 'Unsaved changes', render: (r) => (r.dirty ? 'Saving…' : 'Saved') }]} /></Card>
      <Card title="Storage events"><Table rows={s.events} columns={[{ key: 'at', label: 'Time', render: (r) => new Date(r.at).toLocaleString('en-IN') }, { key: 'msg', label: 'Event' }]} empty="No events." /></Card>
      <Card title="Go-live data controls">
        <p className="muted">Qampus starts with MRV’s real structure, programmes and fee notification, plus starter student, faculty and transaction records so every module can be checked. Before go-live, clear the starter records and import MRV’s student data (Students → Import CSV).</p>
        <div className="row gap wrap">
          <Btn kind="danger" busy={busy} onClick={() => { const v = window.prompt('This removes all students, parents, attendance, marks, invoices and payments. Structure, programmes, fees and staff logins stay. Type CLEAR to confirm.'); if (v === 'CLEAR') run(() => post('/api/admin/clear-records', { confirm: 'CLEAR' }), (r) => `Cleared ${r.cleared.students} starter students and their records`).then(q.reload).catch(() => {}); }}>Clear starter records</Btn>
          <Btn kind="ghost" busy={busy} onClick={() => window.confirm('Re-initialise Qampus with the starter records? All changes are lost.') && run(() => post('/api/admin/reset-demo', {}), 'Qampus re-initialised').then(() => logout('Qampus was re-initialised. Sign in again.')).catch(() => {})}>Re-initialise</Btn>
        </div>
      </Card>
    </div>)}</State>
  );
}

function Users() {
  const q = useApi('/api/admin/users');
  const [run] = useAction();
  return <Card title="Staff accounts"><State q={q}>{(rows) => <Table rows={rows} columns={[{ key: 'username', label: 'Username' }, { key: 'name', label: 'Name' }, { key: 'role', label: 'Role', render: (r) => <Badge>{r.role}</Badge> }, { key: 'lastLogin', label: 'Last login', render: (r) => (r.lastLogin ? new Date(r.lastLogin).toLocaleString('en-IN') : '—') }, { key: 'active', label: 'Status', render: (r) => <Badge tone={r.active ? 'green' : 'red'}>{r.active ? 'Active' : 'Disabled'}</Badge> }, { key: 'a', label: '', sortable: false, render: (r) => <div className="row gap"><Btn small kind="ghost" onClick={() => run(() => put(`/api/admin/users/${r.id}`, { active: !r.active }), 'Updated').then(q.reload).catch(() => {})}>{r.active ? 'Disable' : 'Enable'}</Btn><Btn small kind="ghost" onClick={() => window.confirm(`Reset password for ${r.username} to Welcome@123?`) && run(() => put(`/api/admin/users/${r.id}`, { resetPassword: true }), 'Password reset to Welcome@123').then(q.reload).catch(() => {})}>Reset password</Btn></div> }]} />}</State></Card>;
}

function Audit() {
  const q = useApi('/api/admin/audit');
  return <Card title="Audit log (latest 200)"><State q={q}>{(rows) => <Table rows={rows} columns={[{ key: 'at', label: 'Time', render: (r) => new Date(r.at).toLocaleString('en-IN') }, { key: 'user', label: 'User' }, { key: 'role', label: 'Role' }, { key: 'action', label: 'Action' }]} />}</State></Card>;
}

export function Profile() {
  const { user, tenant, refreshUser } = useAuth();
  const [f, setF] = useState({ currentPassword: '', newPassword: '', confirm: '' });
  const [run, busy] = useAction();
  const [err, setErr] = useState('');
  return (
    <div className="grid2">
      <Card title="My account"><dl className="dl"><dt>Name</dt><dd>{user.name}</dd><dt>Username</dt><dd>{user.username}</dd><dt>Role</dt><dd>{user.role}</dd><dt>Institution</dt><dd>{tenant.name}</dd></dl></Card>
      <Card title="Change password"><form className="stack" onSubmit={(e) => { e.preventDefault(); setErr(''); if (f.newPassword !== f.confirm) return setErr('Passwords do not match'); run(() => post('/api/auth/change-password', f), 'Password changed').then(() => { setF({ currentPassword: '', newPassword: '', confirm: '' }); refreshUser({ mustChangePassword: false }); }).catch((x) => setErr(x.message)); }}>
        <Field label="Current password"><Input type="password" value={f.currentPassword} onChange={(e) => setF({ ...f, currentPassword: e.target.value })} required /></Field>
        <Field label="New password" hint="8+ characters with an uppercase letter and a number"><Input type="password" value={f.newPassword} onChange={(e) => setF({ ...f, newPassword: e.target.value })} required /></Field>
        <Field label="Confirm new password"><Input type="password" value={f.confirm} onChange={(e) => setF({ ...f, confirm: e.target.value })} required /></Field>
        {err && <div className="alert err">{err}</div>}<Btn busy={busy}>Update password</Btn></form></Card>
    </div>
  );
}

import React, { useState } from 'react';
import { useAuth } from '../ctx.jsx';
import { post, put } from '../api.js';
import { useApi, State, Card, Badge, Table, Btn, Modal, Field, Input, Stat, fmtDate, statusTone, useAction } from '../ui.jsx';

export default function Placements() {
  const { user } = useAuth();
  const q = useApi('/api/placements');
  const [run, busy] = useAction();
  const [add, setAdd] = useState(false);
  const [open, setOpen] = useState(null);
  const tpo = ['tpo', 'admin', 'principal'].includes(user.role);
  if (user.role === 'student') return (
    <State q={q}>{(rows) => (
      <div className="grid2">{rows.map((d) => (
        <Card key={d.id} title={<>{d.company} <Badge tone={statusTone[d.status]}>{d.status}</Badge></>}>
          <p><b>{d.role}</b> · {d.ctcLpa ? `${d.ctcLpa} LPA` : 'Stipend / CTC as notified'} · {fmtDate(d.date)}</p><p className="muted small">{d.description} · Min CGPA {d.minCgpa} · Max backlogs {d.maxBacklogs}</p>
          {d.application ? <Badge tone={statusTone[d.application.status]}>Application: {d.application.status}</Badge> : d.eligibility.eligible ? <Btn small busy={busy} onClick={() => run(() => post(`/api/placements/${d.id}/apply`, {}), 'Applied').then(q.reload).catch(() => {})}>Apply</Btn> : <div className="small red-t">Not eligible: {d.eligibility.reasons.join('; ')}</div>}
        </Card>
      ))}</div>
    )}</State>
  );
  return (
    <State q={q}>{(rows) => (
      <div className="stack">
        <div className="grid4"><Stat label="Drives" value={rows.length} /><Stat label="Open" value={rows.filter((r) => r.status === 'open').length} /><Stat label="Applications" value={rows.reduce((a, r) => a + r.applications.length, 0)} /><Stat label="Selected" value={rows.reduce((a, r) => a + r.applications.filter((x) => x.status === 'selected').length, 0)} tone="green" /></div>
        <Card title="Placement drives" actions={tpo && <Btn small onClick={() => setAdd(true)}>+ New drive</Btn>}>
          <Table rows={rows} onRow={(r) => setOpen(r)} columns={[{ key: 'company', label: 'Company' }, { key: 'role', label: 'Role' }, { key: 'ctcLpa', label: 'CTC (LPA)', num: true, render: (r) => r.ctcLpa ?? 'As notified' }, { key: 'date', label: 'Date', render: (r) => fmtDate(r.date) }, { key: 'minCgpa', label: 'Min CGPA', num: true }, { key: 'eligibleCount', label: 'Eligible', num: true }, { key: 'apps', label: 'Applied', num: true, render: (r) => r.applications.length }, { key: 'status', label: '', render: (r) => <Badge tone={statusTone[r.status]}>{r.status}</Badge> }]} />
        </Card>
        {open && <Modal title={`${open.company} — applications`} onClose={() => setOpen(null)} wide>
          <Table rows={rows.find((r) => r.id === open.id).applications} empty="No applications yet." columns={[{ key: 'rollNo', label: 'Roll No' }, { key: 'name', label: 'Name' }, { key: 'cgpa', label: 'CGPA', num: true }, { key: 'status', label: 'Status', render: (a) => (tpo ? <select className="input" value={a.status} onChange={(e) => run(() => put(`/api/placements/applications/${a.id}`, { status: e.target.value }), 'Updated').then(q.reload).catch(() => {})}>{['applied', 'shortlisted', 'selected', 'rejected'].map((s) => <option key={s}>{s}</option>)}</select> : <Badge tone={statusTone[a.status]}>{a.status}</Badge>) }]} />
        </Modal>}
        {add && <NewDrive onClose={() => { setAdd(false); q.reload(); }} />}
      </div>
    )}</State>
  );
}

function NewDrive({ onClose }) {
  const [f, setF] = useState({ company: '', role: '', ctcLpa: 4, date: '', minCgpa: 6.5, maxBacklogs: 0, description: '' });
  const [run, busy] = useAction();
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  return <Modal title="New placement drive" onClose={onClose}><form className="form2" onSubmit={(e) => { e.preventDefault(); run(() => post('/api/placements', f), 'Drive created').then(onClose).catch(() => {}); }}>
    <Field label="Company"><Input value={f.company} onChange={set('company')} required /></Field><Field label="Role"><Input value={f.role} onChange={set('role')} required /></Field>
    <Field label="CTC (LPA)"><Input type="number" step="0.1" value={f.ctcLpa} onChange={set('ctcLpa')} /></Field><Field label="Drive date"><Input type="date" value={f.date} onChange={set('date')} required /></Field>
    <Field label="Min CGPA"><Input type="number" step="0.1" value={f.minCgpa} onChange={set('minCgpa')} /></Field><Field label="Max backlogs"><Input type="number" value={f.maxBacklogs} onChange={set('maxBacklogs')} /></Field>
    <Field label="Process"><Input value={f.description} onChange={set('description')} /></Field><div className="row end"><Btn busy={busy}>Create</Btn></div></form></Modal>;
}

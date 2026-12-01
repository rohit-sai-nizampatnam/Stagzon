import React, { useEffect, useState } from 'react';
import { useAuth } from '../ctx.jsx';
import { post } from '../api.js';
import { useApi, State, Card, Badge, Table, Btn, Select, Tabs, Stat, statusTone, useAction, useToast } from '../ui.jsx';

export default function Evaluation() {
  const { user } = useAuth();
  const exams = useApi('/api/exams');
  const subs = useApi('/api/lms/subjects');
  const [examId, setExamId] = useState('');
  const cell = ['examcell', 'admin', 'principal'].includes(user.role);
  return (
    <State q={exams}>{(list) => {
      const open = list.filter((e) => e.status !== 'published');
      const ex = list.find((e) => e.id === examId) || open[0] || list[0];
      return (
        <div className="stack">
          <Card title="Evaluation" actions={<Select value={ex?.id} onChange={(e) => setExamId(e.target.value)} options={list.map((e) => ({ value: e.id, label: `${e.name} (${e.status})` }))} />}>
            {ex && <ExamStatus ex={ex} cell={cell} reload={exams.reload} />}
          </Card>
          {ex && <MarksArea key={ex.id} ex={ex} cell={cell} role={user.role} mySubjects={subs.data || []} reload={exams.reload} />}
        </div>
      );
    }}</State>
  );
}

function ExamStatus({ ex, cell, reload }) {
  const [run, busy] = useAction();
  const steps = ['scheduled', 'marks-entry', 'published'];
  return (
    <div className="row between wrap gap">
      <div className="steps">{steps.map((s, i) => <div key={s} className={`step ${steps.indexOf(ex.status) >= i ? 'done' : ''}`}><i>{i + 1}</i>{{ scheduled: 'Exam scheduled', 'marks-entry': 'Marks entry & validation', published: 'Results published' }[s]}</div>)}</div>
      {cell && ex.status === 'scheduled' && <Btn busy={busy} onClick={() => run(() => post(`/api/exams/${ex.id}/status`, { status: 'marks-entry' }), 'Marks entry opened for faculty').then(reload).catch(() => {})}>Open marks entry</Btn>}
      {cell && ex.status === 'marks-entry' && <Btn busy={busy} onClick={() => run(() => post(`/api/exams/${ex.id}/publish`, {}), 'Results published').then(reload).catch(() => {})}>Publish results</Btn>}
    </div>
  );
}

function MarksArea({ ex, cell, role, mySubjects, reload }) {
  const [tab, setTab] = useState(cell || role === 'hod' ? 'validation' : 'entry');
  const val = useApi(cell || role === 'hod' ? `/api/exams/${ex.id}/validation` : null);
  const allowed = cell ? ex.subjectIds : ex.subjectIds.filter((id) => mySubjects.some((s) => s.id === id));
  const [picked, setSubjectId] = useState('');
  const subjectId = allowed.includes(picked) ? picked : allowed[0] || '';
  const label = (id) => ex.schedule.find((s) => s.subjectId === id);
  return (
    <Card title="Marks" actions={<Tabs value={tab} onChange={setTab} tabs={[{ value: 'entry', label: 'Marks entry' }, ...(val.data || val.loading ? [{ value: 'validation', label: 'Validation & verification' }] : [])]} />}>
      {tab === 'entry' && (allowed.length ? <>
        <Select value={subjectId} onChange={(e) => setSubjectId(e.target.value)} options={allowed.map((id) => ({ value: id, label: `${label(id)?.code} · ${label(id)?.subject} · ${label(id)?.section || ''}` }))} />
        <Entry key={subjectId} ex={ex} subjectId={subjectId} onSaved={() => val.reload?.()} />
      </> : <p className="muted">You have no subjects in this exam.</p>)}
      {tab === 'validation' && <Validation q={val} ex={ex} cell={cell} onOpen={(id) => { setSubjectId(id); setTab('entry'); }} reload={reload} />}
    </Card>
  );
}

function Entry({ ex, subjectId, onSaved }) {
  const q = useApi(`/api/exams/${ex.id}/marks?subjectId=${subjectId}`);
  const [rows, setRows] = useState(null);
  const [errors, setErrors] = useState([]);
  const [run, busy] = useAction();
  const toast = useToast();
  useEffect(() => { if (q.data) setRows(q.data.rows.map((r) => ({ ...r }))); }, [q.data]);
  if (!q.data || !rows) return <State q={q}>{() => null}</State>;
  const L = q.data.limits;
  const locked = ex.status !== 'marks-entry' || (q.data.status === 'verified');
  const upd = (i, k, v) => setRows(rows.map((r, j) => (j === i ? { ...r, [k]: v === '' ? null : k === 'absent' ? v : Number(v) } : r)));
  const bad = (r) => (r.internal == null || r.internal < 0 || r.internal > L.internalMax) || (!r.absent && (r.external == null || r.external < 0 || r.external > L.externalMax));
  const save = () => {
    setErrors([]);
    run(() => post(`/api/exams/${ex.id}/marks`, { subjectId, rows: rows.map((r) => ({ studentId: r.studentId, internal: r.internal, external: r.external, absent: r.absent })) }), (r) => `Saved marks for ${r.saved} students`).then(() => { q.reload(); onSaved(); }).catch((e) => { if (e.details?.errors) { setErrors(e.details.errors); toast(`${e.details.errors.length} row(s) need fixing`, 'err'); } });
  };
  const total = (r) => (r.internal ?? 0) + (r.absent ? 0 : r.external ?? 0);
  return (
    <div className="stack mt">
      <div className="row between wrap"><div className="muted small">Internal 0–{L.internalMax} · External 0–{L.externalMax} · Pass: external ≥ {L.externalPassMin} and total ≥ {L.totalPassMin}% · Status <Badge tone={statusTone[q.data.status]}>{q.data.status}</Badge></div>
        {ex.status === 'scheduled' && <Badge tone="amber">Marks entry not opened by the exam cell yet</Badge>}</div>
      {errors.length > 0 && <div className="alert err"><b>Nothing was saved.</b> Fix these rows: {errors.slice(0, 6).join(' · ')}{errors.length > 6 ? ' …' : ''}</div>}
      <div className="tbl-wrap"><table className="tbl marks">
        <thead><tr><th>Roll No</th><th>Name</th><th className="num">Internal</th><th className="num">External</th><th>Absent</th><th className="num">Total</th><th>Result</th></tr></thead>
        <tbody>{rows.map((r, i) => {
          const pass = !r.absent && (r.external ?? 0) >= L.externalPassMin && total(r) >= L.totalPassMin;
          return <tr key={r.studentId} className={bad(r) && (r.internal != null || r.external != null) ? 'row-err' : ''}>
            <td>{r.rollNo}</td><td>{r.name}{!r.eligible && <Badge tone="red">withheld</Badge>}</td>
            <td className="num"><input className="input num-in" type="number" min="0" max={L.internalMax} value={r.internal ?? ''} disabled={locked} onChange={(e) => upd(i, 'internal', e.target.value)} /></td>
            <td className="num"><input className="input num-in" type="number" min="0" max={L.externalMax} value={r.absent ? '' : r.external ?? ''} disabled={locked || r.absent} onChange={(e) => upd(i, 'external', e.target.value)} /></td>
            <td><input type="checkbox" checked={!!r.absent} disabled={locked} onChange={(e) => upd(i, 'absent', e.target.checked)} /></td>
            <td className="num">{r.internal != null ? total(r) : ''}</td>
            <td>{r.internal != null && (r.absent || r.external != null) ? <Badge tone={pass ? 'green' : 'red'}>{r.absent ? 'AB' : pass ? 'Pass' : 'Fail'}</Badge> : ''}</td>
          </tr>;
        })}</tbody>
      </table></div>
      {!locked && <div className="row end gap"><span className="muted small">{rows.filter(bad).length} row(s) incomplete</span><Btn busy={busy} onClick={save}>Save marks</Btn></div>}
    </div>
  );
}

function Validation({ q, ex, cell, onOpen, reload }) {
  const [run] = useAction();
  const verify = (r, ack) => run(() => post(`/api/exams/${ex.id}/verify`, { subjectId: r.subjectId, acknowledgeAnomalies: ack }), `${r.code} verified and locked`).then(() => { q.reload(); reload(); }).catch((e) => { if (e.status === 409 && window.confirm(`${e.message}`)) verify(r, true); });
  return (
    <State q={q}>{(rows) => (<>
      <div className="grid4"><Stat label="Subjects" value={rows.length} /><Stat label="Verified" value={rows.filter((r) => r.status === 'verified').length} tone="green" /><Stat label="Missing marks" value={rows.reduce((a, r) => a + r.missing, 0)} tone="amber" /><Stat label="Moderation flags" value={rows.reduce((a, r) => a + r.anomalies, 0)} /></div>
      <Table rows={rows} columns={[
        { key: 'code', label: 'Code' }, { key: 'name', label: 'Subject' }, { key: 'section', label: 'Section' },
        { key: 'entered', label: 'Entered', num: true, render: (r) => `${r.entered}/${r.students}` },
        { key: 'missing', label: 'Missing', num: true, render: (r) => (r.missing ? <b className="red-t">{r.missing}</b> : 0) },
        { key: 'anomalies', label: 'Flags', num: true, render: (r) => (r.anomalies ? <Badge tone="amber">{r.anomalies}</Badge> : 0) },
        { key: 'status', label: 'Status', render: (r) => <Badge tone={statusTone[r.status]}>{r.status}</Badge> },
        { key: 'a', label: '', sortable: false, render: (r) => <div className="row gap"><Btn small kind="ghost" onClick={() => onOpen(r.subjectId)}>Open</Btn>{cell && ex.status === 'marks-entry' && r.status !== 'verified' && <Btn small onClick={() => verify(r, false)} disabled={r.missing > 0}>Verify</Btn>}</div> },
      ]} />
      <p className="muted small">Flags mark students with very high internal but very low external marks for moderation review. Results can be published only after every subject is verified.</p>
    </>)}</State>
  );
}

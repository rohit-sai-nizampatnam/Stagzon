import React, { useState } from 'react';
import { useAuth, isStudentSide } from '../ctx.jsx';
import { download } from '../api.js';
import { useApi, State, Card, Badge, Table, Btn, Select, Stat, Bars, fmtDate, printArea } from '../ui.jsx';

export default function Results() {
  const { user } = useAuth();
  return isStudentSide(user.role) ? <GradeCard id={user.studentId} /> : <ExamResults />;
}

export function GradeCard({ id }) {
  const q = useApi(`/api/results/student/${id}`);
  return (
    <State q={q}>{(r) => (
      <div className="stack">
        <div className="grid4"><Stat label="CGPA" value={r.cgpa ?? '—'} /><Stat label="Credits earned" value={r.creditsEarned} /><Stat label="Backlogs" value={r.backlogs.length} tone={r.backlogs.length ? 'red' : 'green'} /><Stat label="Exams" value={r.exams.length} /></div>
        {r.backlogs.length > 0 && <div className="alert err">Backlogs: {r.backlogs.map((b) => `${b.code} ${b.name}`).join(', ')}. Register for the supplementary examination under Examinations.</div>}
        {r.exams.length === 0 && <Card><p className="muted">No published results yet.</p></Card>}
        {r.exams.map((e) => (
          <Card key={e.examId} title={e.name} actions={<Btn small kind="ghost" onClick={() => printArea(`gc-${e.examId}`)}>Print grade card</Btn>}>
            <div id={`gc-${e.examId}`} className="doc">
              <div className="doc-h"><img className="doc-logo" src="/mrv-logo.png" alt="Malla Reddy Vishwavidyapeeth" /><div><b>{r.institution}</b><div>GRADE CARD · {e.name}</div></div></div>
              <dl className="dl"><dt>Name</dt><dd>{r.student.name}</dd><dt>Roll No</dt><dd>{r.student.rollNo}</dd><dt>Programme</dt><dd>{r.student.programme}</dd></dl>
              <Table rows={e.subjects} columns={[{ key: 'code', label: 'Code' }, { key: 'name', label: 'Subject' }, { key: 'credits', label: 'Credits', num: true }, { key: 'internal', label: 'Internal', num: true }, { key: 'external', label: 'External', num: true }, { key: 'total', label: 'Total', num: true }, { key: 'grade', label: 'Grade', render: (x) => <Badge tone={x.pass ? 'green' : 'red'}>{x.grade}</Badge> }, { key: 'points', label: 'GP', num: true }]} />
              <div className="row between mt"><b>SGPA: {e.sgpa}</b><b>Result: {e.passed ? 'PASS' : 'FAIL'}</b><span className="small">CGPA to date: {r.cgpa ?? '—'} · Published {fmtDate(e.publishedAt)}</span></div>
            </div>
          </Card>
        ))}
      </div>
    )}</State>
  );
}

function ExamResults() {
  const exams = useApi('/api/exams');
  const [id, setId] = useState('');
  return (
    <State q={exams}>{(list) => {
      const pub = list.filter((e) => e.status === 'published');
      if (!pub.length) return <Card><p className="muted">No results have been published yet.</p></Card>;
      const ex = pub.find((e) => e.id === id) || pub[0];
      return <Card title="Semester results" actions={<><Select value={ex.id} onChange={(e) => setId(e.target.value)} options={pub.map((e) => ({ value: e.id, label: e.name }))} /><Btn small kind="ghost" onClick={() => download('/api/reports/export/results', 'results.csv').catch(() => {})}>Export CSV</Btn></>}><ExamResult id={ex.id} /></Card>;
    }}</State>
  );
}

function ExamResult({ id }) {
  const q = useApi(`/api/results/exam/${id}`);
  return (
    <State q={q}>{(r) => (
      <div className="stack">
        <div className="grid4"><Stat label="Students" value={r.students.length} /><Stat label="Pass %" value={`${r.passPct}%`} tone={r.passPct >= 75 ? 'green' : 'amber'} /><Stat label="Top SGPA" value={r.students[0]?.sgpa ?? '—'} sub={r.students[0]?.name} /><Stat label="With backlogs" value={r.students.filter((s) => !s.passed).length} tone="red" /></div>
        <Card title="Subject-wise pass %"><Bars data={r.bySubject.map((s) => ({ label: s.code, value: s.passPct, color: s.passPct < 70 ? 'var(--amber)' : undefined }))} format={(v) => `${v}%`} max={100} /></Card>
        <Table rows={r.students} columns={[{ key: 'rollNo', label: 'Roll No' }, { key: 'name', label: 'Name' }, { key: 'section', label: 'Section' }, { key: 'sgpa', label: 'SGPA', num: true }, { key: 'passed', label: 'Result', render: (s) => <Badge tone={s.passed ? 'green' : 'red'}>{s.passed ? 'Pass' : `Fail (${s.failed.join(', ')})`}</Badge> }]} />
      </div>
    )}</State>
  );
}

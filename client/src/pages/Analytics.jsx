import React from 'react';
import { useAuth } from '../ctx.jsx';
import { download } from '../api.js';
import { useApi, State, Card, Badge, Table, Btn, Bars, Line, inr, pctTone } from '../ui.jsx';

export default function Analytics() {
  const { user } = useAuth();
  const q = useApi('/api/reports/overview');
  const ai = useApi(['admin', 'principal', 'hod'].includes(user.role) ? '/api/ai/insights' : null);
  const exp = (k) => download(`/api/reports/export/${k}`, `${k}.csv`).catch(() => {});
  return (
    <div className="stack">
      {ai.data && <Card title={<>✦ AI insights for leadership <Badge tone={ai.data.source === 'bedrock' ? 'blue' : 'grey'}>{ai.data.source === 'bedrock' ? 'Amazon Bedrock' : 'Rule engine'}</Badge></>}>
        <p><b>{ai.data.headline}</b></p>
        <ul className="insights">{ai.data.items.map((i, k) => <li key={k} className={i.level}><Badge tone={{ high: 'red', medium: 'amber', low: 'blue', info: 'green' }[i.level]}>{i.area}</Badge> {i.text}</li>)}</ul>
      </Card>}
      <State q={q}>{(r) => (<>
        <Card title="Department-wise report" actions={<><Btn small kind="ghost" onClick={() => exp('attendance')}>Attendance CSV</Btn><Btn small kind="ghost" onClick={() => exp('results')}>Results CSV</Btn><Btn small kind="ghost" onClick={() => exp('fees')}>Fees CSV</Btn></>}>
          <Table rows={r.departments} columns={[
            { key: 'code', label: 'Dept' }, { key: 'students', label: 'Students', num: true }, { key: 'faculty', label: 'Faculty', num: true },
            { key: 'avgAttendance', label: 'Avg attendance', num: true, render: (d) => <b className={`${pctTone(d.avgAttendance)}-t`}>{d.avgAttendance}%</b> },
            { key: 'shortage', label: 'Short', num: true }, { key: 'avgCgpa', label: 'Avg CGPA', num: true, render: (d) => d.avgCgpa ?? '—' },
            { key: 'passPct', label: 'All-clear %', num: true, render: (d) => (d.passPct == null ? '—' : `${d.passPct}%`) }, { key: 'backlogs', label: 'Backlogs', num: true },
            { key: 'feeCollectionPct', label: 'Fees collected', num: true, render: (d) => `${d.feeCollectionPct}%` }, { key: 'feeDue', label: 'Due', num: true, render: (d) => inr(d.feeDue) },
            { key: 'syllabusCoverage', label: 'Syllabus', num: true, render: (d) => `${d.syllabusCoverage}%` }, { key: 'placed', label: 'Placed', num: true },
          ]} />
        </Card>
        <div className="grid2">
          <Card title="Attendance trend (weekly)"><Line data={r.weeklyAttendance} x="week" y="pct" format={(v) => `${Math.round(v)}%`} /></Card>
          <Card title="Attendance distribution"><Bars data={r.attendanceDistribution.map((b, i) => ({ label: b.label, value: b.count, color: i < 2 ? 'var(--red)' : undefined }))} /></Card>
        </div>
        <div className="grid2">
          <Card title="CGPA distribution (student performance)"><Bars data={r.cgpaDistribution.map((b) => ({ label: b.label, value: b.count }))} /></Card>
          <Card title="Top performers"><Table rows={r.toppers} columns={[{ key: 'rollNo', label: 'Roll No' }, { key: 'name', label: 'Name' }, { key: 'section', label: 'Section' }, { key: 'cgpa', label: 'CGPA', num: true }]} empty="No published results in scope." /></Card>
        </div>
        <Card title="Section-wise attendance"><Bars data={r.sections.map((s) => ({ label: s.section.split('·')[0].replace('B.Tech ', '').trim() + ' ' + s.section.split('·').slice(-1)[0], value: s.avgAttendance }))} format={(v) => `${v}%`} max={100} /></Card>
      </>)}</State>
    </div>
  );
}

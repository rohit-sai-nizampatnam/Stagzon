import React from 'react';
import { useAuth, Link, isStudentSide } from '../ctx.jsx';
import { useApi, State, Card, Stat, Badge, Table, Meter, inr, fmtDate, pctTone, statusTone, Bars } from '../ui.jsx';

export default function Dashboard() {
  const { user } = useAuth();
  const q = useApi('/api/dashboard');
  return <State q={q}>{(d) => (d.kind === 'student' ? <StudentDash d={d} parent={user.role === 'parent'} /> : <StaffDash d={d} role={user.role} name={user.name} />)}</State>;
}

function Notices({ items }) {
  return <Card title="Notices" actions={<Link to="/notices">All</Link>}>{items.length ? items.map((n) => <div key={n.id} className="notice"><b>{n.pinned && '📌 '}{n.title}</b><p>{n.body}</p><small>{n.createdBy} · {fmtDate(n.createdAt)}</small></div>) : <p className="muted">No notices.</p>}</Card>;
}

function StudentDash({ d, parent }) {
  const a = d.attendance;
  const el = d.exam?.eligibility;
  return (
    <div className="stack">
      <div className="hello">
        <div><h2>{parent ? `Ward: ${d.student.name}` : `Hello, ${d.student.name.split(' ')[0]}`}</h2><p className="muted">{d.student.rollNo} · {d.student.section}</p></div>
      </div>
      <div className="grid4">
        <Stat label="Attendance" value={`${a.pct}%`} sub={<Badge tone={statusTone[a.status]}>{a.status === 'eligible' ? 'Eligible' : a.status === 'condonation' ? 'Needs condonation' : 'Detained'}</Badge>} tone={pctTone(a.pct)} />
        <Stat label="CGPA" value={d.results.cgpa ?? '—'} sub={`${d.results.backlogs} backlog(s) · ${d.results.creditsEarned} credits`} />
        <Stat label="Fee balance" value={inr(d.fees.due)} sub={d.fees.overdueAmount ? <span className="red-t">Overdue {inr(d.fees.overdueAmount)}</span> : 'No overdue fees'} tone={d.fees.due ? 'amber' : 'green'} />
        <Stat label="Pending assignments" value={d.pendingAssignments} sub={<Link to="/courses">Open courses</Link>} />
      </div>
      {d.exam && (
        <Card title={d.exam.name} actions={<Link to="/exams">Exams →</Link>}>
          <p>First paper on <b>{fmtDate(d.exam.firstDate)}</b>.</p>
          {el.eligible ? <div className="alert ok">Hall ticket is available. Download it from Examinations.</div> : <div className="alert err"><b>Hall ticket on hold:</b> {el.reasons.join(' · ')}</div>}
        </Card>
      )}
      <div className="grid2">
        <Card title="Subject-wise attendance">
          {d.subjectAttendance.map((s) => <div key={s.subjectId} className="meter-row"><span>{s.name}</span><Meter value={s.pct} /><b className={`${pctTone(s.pct)}-t`}>{s.pct}%</b></div>)}
        </Card>
        <Card title="Today's classes">{d.today.length ? <Table columns={[{ key: 'period', label: 'Period' }, { key: 'subject', label: 'Subject' }]} rows={d.today} /> : <p className="muted">No classes today.</p>}</Card>
      </div>
      <Notices items={d.notices} />
    </div>
  );
}

const GREET = { admin: 'Institution overview', principal: 'Institution overview', hod: 'Department overview', faculty: 'Your classes at a glance', examcell: 'Examinations overview', accounts: 'Fee collection overview', warden: 'Hostel overview', tpo: 'Placements overview' };

function StaffDash({ d, role, name }) {
  const c = d.counts;
  return (
    <div className="stack">
      <div className="hello"><div><h2>{GREET[role]}</h2><p className="muted">Welcome, {name.split('(')[0]}</p></div></div>
      <div className="grid4">
        <Stat label="Students" value={c.students} sub={`${c.sections} sections`} />
        <Stat label="Avg attendance" value={`${d.attendance.average}%`} tone={pctTone(d.attendance.average)} sub={`${d.attendance.condonation} condonation · ${d.attendance.detained} detained`} />
        <Stat label="Fees collected" value={inr(d.fees.collected)} sub={`of ${inr(d.fees.billed)} · today ${inr(d.fees.collectedToday)}`} />
        <Stat label="Missed attendance" value={d.attendance.missedEntries} tone={d.attendance.missedEntries ? 'amber' : 'green'} sub={<Link to="/attendance">Review</Link>} />
      </div>
      <div className="grid4">
        <Stat label="Faculty" value={c.faculty} sub={`${c.subjects} subjects this semester`} />
        <Stat label="Hostel occupancy" value={`${d.hostel.occupied}/${d.hostel.beds}`} sub="beds" />
        <Stat label="Transport riders" value={d.transport.riders} sub={`${d.transport.routes} routes`} />
        <Stat label="Placement offers" value={d.placements.selected} sub={`${d.placements.openDrives} open drives`} />
      </div>
      <div className="grid2">
        <Card title="Students at risk (attendance)" actions={<Link to="/attendance">Details</Link>}>
          <Table columns={[{ key: 'rollNo', label: 'Roll No' }, { key: 'name', label: 'Name' }, { key: 'pct', label: '%', num: true, render: (r) => <b className={`${pctTone(r.pct)}-t`}>{r.pct}%</b> }, { key: 'status', label: 'Status', render: (r) => <Badge tone={statusTone[r.status]}>{r.status}</Badge> }]} rows={d.atRisk} empty="Everyone meets the attendance requirement." />
        </Card>
        <Card title="Fee collection">
          <Bars data={[{ label: 'Billed', value: d.fees.billed, color: 'var(--line-strong)' }, { label: 'Collected', value: d.fees.collected }, { label: 'Due', value: d.fees.billed - d.fees.collected, color: 'var(--amber)' }]} format={(v) => (v >= 1e7 ? '₹' + (v / 1e7).toFixed(2) + ' Cr' : '₹' + (v / 1e5).toFixed(1) + ' L')} />
          <div className="row gap wrap mt">{d.exams.map((e) => <Badge key={e.id} tone={statusTone[e.status]}>{e.name}: {e.status}</Badge>)}</div>
        </Card>
      </div>
      <Notices items={d.notices} />
    </div>
  );
}

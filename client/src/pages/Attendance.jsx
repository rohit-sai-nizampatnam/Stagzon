import React, { useEffect, useState } from 'react';
import { useAuth, isStudentSide } from '../ctx.jsx';
import { post, get, download } from '../api.js';
import { useApi, State, Card, Badge, Table, Btn, Modal, Input, Tabs, Stat, Meter, fmtDate, pctTone, statusTone, useAction, cls } from '../ui.jsx';

const todayStr = () => new Date(Date.now() + 5.5 * 3600e3).toISOString().slice(0, 10);

export default function Attendance() {
  const { user } = useAuth();
  if (isStudentSide(user.role)) return <StudentAttendance parent={user.role === 'parent'} id={user.studentId} />;
  return <StaffAttendance role={user.role} />;
}

function StaffAttendance({ role }) {
  const [tab, setTab] = useState('mark');
  const missed = useApi('/api/attendance/missed');
  return (
    <div className="stack">
      <Tabs value={tab} onChange={setTab} tabs={[{ value: 'mark', label: 'Mark attendance' }, { value: 'missed', label: 'Missed attendance', count: missed.data?.length }, { value: 'report', label: 'Shortage report' }, { value: 'faculty', label: 'Faculty attendance' }]} />
      {tab === 'mark' && <MarkTab />}
      {tab === 'missed' && <MissedTab q={missed} />}
      {tab === 'report' && <ReportTab />}
      {tab === 'faculty' && <FacultyTab role={role} />}
    </div>
  );
}

function MarkTab() {
  const [date, setDate] = useState(todayStr());
  const q = useApi(`/api/attendance/my-classes?date=${date}`);
  const [open, setOpen] = useState(null);
  return (
    <Card title="Classes" actions={<Input type="date" value={date} max={todayStr()} onChange={(e) => setDate(e.target.value)} />}>
      <State q={q} empty="No classes scheduled on this day.">{(rows) => <Table rows={rows} columns={[
        { key: 'period', label: 'Period' }, { key: 'section', label: 'Section' }, { key: 'subject', label: 'Subject' },
        { key: 'marked', label: 'Status', render: (r) => <Badge tone={r.marked ? 'green' : 'amber'}>{r.marked ? 'Marked' : 'Pending'}</Badge> },
        { key: 'a', label: '', sortable: false, render: (r) => <Btn small kind={r.marked ? 'ghost' : 'primary'} onClick={() => setOpen(r)}>{r.marked ? 'Edit' : 'Take attendance'}</Btn> },
      ]} />}</State>
      {open && <Sheet slot={open} onClose={() => { setOpen(null); q.reload(); }} />}
    </Card>
  );
}

export function Sheet({ slot, onClose }) {
  const url = `/api/attendance/sheet?sectionId=${slot.sectionId}&subjectId=${slot.subjectId}&date=${slot.date}&period=${slot.period}`;
  const q = useApi(url);
  const [present, setPresent] = useState(null);
  const [qr, setQr] = useState(null);
  const [run, busy] = useAction();
  useEffect(() => { if (q.data && !present) setPresent(Object.fromEntries(q.data.students.map((s) => [s.id, s.present]))); }, [q.data]); // eslint-disable-line
  // poll QR check-ins
  useEffect(() => {
    if (!qr) return;
    const t = setInterval(async () => { try { const r = await get(url, { cache: false }); setPresent((p) => ({ ...p, ...Object.fromEntries(r.data.students.filter((s) => s.present).map((s) => [s.id, true])) })); setQr((x) => ({ ...x, present: r.data.qr?.present ?? x.present })); } catch { /* keep polling */ } }, 4000);
    return () => clearInterval(t);
  }, [qr, url]);
  const isToday = slot.date === todayStr();
  const startQr = () => run(() => post('/api/attendance/qr', { sectionId: slot.sectionId, subjectId: slot.subjectId, period: slot.period })).then((r) => { setQr(r); setPresent((p) => Object.fromEntries(Object.keys(p).map((k) => [k, false]))); }).catch(() => {});
  const save = () => run(() => post('/api/attendance', { sectionId: slot.sectionId, subjectId: slot.subjectId, date: slot.date, period: slot.period, absentees: Object.entries(present).filter(([, v]) => !v).map(([k]) => k), mode: qr ? 'qr' : 'manual' }), (r) => `${r.updated ? 'Updated' : 'Saved'}: ${r.present}/${r.total} present`).then(onClose).catch(() => {});
  const count = present ? Object.values(present).filter(Boolean).length : 0;
  return (
    <Modal title={`${slot.subject} · P${slot.period} · ${fmtDate(slot.date)}`} onClose={onClose} wide>
      <State q={q}>{(d) => present && (
        <div className="stack">
          <div className="row between wrap gap">
            <div><b>{count}</b> / {d.students.length} present {d.existing && <Badge tone="blue">Already marked — saving will correct it</Badge>}</div>
            <div className="row gap">
              <Btn small kind="ghost" onClick={() => setPresent(Object.fromEntries(d.students.map((s) => [s.id, true])))}>All present</Btn>
              <Btn small kind="ghost" onClick={() => setPresent(Object.fromEntries(d.students.map((s) => [s.id, false])))}>All absent</Btn>
              {isToday && <Btn small kind="ai" onClick={startQr} busy={busy}>{qr ? 'Refresh QR' : 'Use QR attendance'}</Btn>}
            </div>
          </div>
          {qr && <div className="qr-box">
            <img alt="QR code" src={`https://api.qrserver.com/v1/create-qr-code/?size=180x180&data=QAMPUS-ATT:${qr.code}`} onError={(e) => { e.currentTarget.style.display = 'none'; }} />
            <div><div className="muted">Students scan or enter code</div><div className="qr-code">{qr.code}</div><div className="muted small">Valid 5 minutes · {qr.present || 0} checked in · list updates automatically</div></div>
          </div>}
          <div className="att-grid">{d.students.map((s) => (
            <button key={s.id} className={cls('att', present[s.id] ? 'p' : 'a')} onClick={() => setPresent({ ...present, [s.id]: !present[s.id] })}>
              <b>{s.rollNo.slice(-3)}</b><span>{s.name}</span><small className={`${pctTone(s.overall)}-t`}>{s.overall}%</small>
            </button>
          ))}</div>
          <div className="row end"><Btn busy={busy} onClick={save}>Save attendance</Btn></div>
        </div>
      )}</State>
    </Modal>
  );
}

function MissedTab({ q }) {
  const [open, setOpen] = useState(null);
  return (
    <Card title="Periods with no attendance (last 7 days)">
      <State q={q} empty="All caught up — no missed attendance entries.">{(rows) => <Table rows={rows} columns={[{ key: 'date', label: 'Date', render: (r) => fmtDate(r.date) }, { key: 'period', label: 'P' }, { key: 'section', label: 'Section' }, { key: 'subject', label: 'Subject' }, { key: 'faculty', label: 'Faculty' }, { key: 'a', label: '', sortable: false, render: (r) => <Btn small onClick={() => setOpen(r)}>Enter now</Btn> }]} />}</State>
      {open && <Sheet slot={open} onClose={() => { setOpen(null); q.reload(); }} />}
    </Card>
  );
}

function ReportTab() {
  const q = useApi('/api/attendance/summary');
  const [f, setF] = useState('short');
  return (
    <Card title="Attendance shortage report" actions={<><Tabs value={f} onChange={setF} tabs={[{ value: 'short', label: 'Below 75%' }, { value: 'all', label: 'All students' }]} /><Btn small kind="ghost" onClick={() => download('/api/reports/export/attendance', 'attendance.csv').catch(() => {})}>Export CSV</Btn></>}>
      <State q={q}>{(rows) => <Table rows={f === 'short' ? rows.filter((r) => r.status !== 'eligible') : rows} columns={[{ key: 'rollNo', label: 'Roll No' }, { key: 'name', label: 'Name' }, { key: 'section', label: 'Section' }, { key: 'held', label: 'Held', num: true }, { key: 'attended', label: 'Attended', num: true }, { key: 'pct', label: '%', num: true, render: (r) => <b className={`${pctTone(r.pct)}-t`}>{r.pct}%</b> }, { key: 'status', label: 'Status', render: (r) => <Badge tone={statusTone[r.status]}>{r.status}</Badge> }]} empty="No students below the minimum." />}</State>
    </Card>
  );
}

function FacultyTab({ role }) {
  const q = useApi('/api/faculty-attendance');
  const [run, busy] = useAction();
  const facultyRole = ['faculty', 'hod'].includes(role);
  return (
    <Card title="Faculty attendance" actions={facultyRole && <><Btn small busy={busy} onClick={() => run(() => post('/api/faculty-attendance', { mode: 'Web' }), (r) => r.message || `Checked in at ${r.inTime}`).then(q.reload).catch(() => {})}>Check in (Web)</Btn><Btn small kind="ghost" busy={busy} onClick={() => run(() => post('/api/faculty-attendance', { mode: 'QR' }), 'Checked in via campus QR').then(q.reload).catch(() => {})}>Scan campus QR</Btn></>}>
      <State q={q}>{(rows) => <Table max={150} rows={rows} columns={[{ key: 'date', label: 'Date', render: (r) => fmtDate(r.date) }, { key: 'name', label: 'Faculty' }, { key: 'status', label: 'Status', render: (r) => <Badge tone={statusTone[r.status]}>{r.status}</Badge> }, { key: 'inTime', label: 'In time' }, { key: 'mode', label: 'Mode' }]} />}</State>
    </Card>
  );
}

function StudentAttendance({ parent, id }) {
  const dash = useApi('/api/dashboard');
  const log = useApi(`/api/attendance/student/${id}`);
  const [code, setCode] = useState('');
  const [run, busy] = useAction();
  return (
    <div className="stack">
      <State q={dash}>{(d) => (
        <div className="grid2">
          <Card title="Overall">
            <div className="grid2"><Stat label="Attendance" value={`${d.attendance.pct}%`} tone={pctTone(d.attendance.pct)} sub={`${d.attendance.attended}/${d.attendance.held} periods`} /><Stat label="Status" value={<Badge tone={statusTone[d.attendance.status]}>{d.attendance.status}</Badge>} sub={`Minimum ${d.attendance.min}% · condonation from ${d.attendance.condonationMin}%`} /></div>
            {d.attendance.pct < d.attendance.min && <div className="alert err mt">Below {d.attendance.min}%. {d.attendance.status === 'condonation' ? 'Apply for condonation through the exam cell before the hall ticket date.' : 'Detained as per regulation — contact your HOD.'}</div>}
          </Card>
          <Card title="Subject-wise">{d.subjectAttendance.map((s) => <div key={s.subjectId} className="meter-row"><span>{s.name}</span><Meter value={s.pct} /><b>{s.pct}%</b></div>)}</Card>
        </div>
      )}</State>
      {!parent && <Card title="QR check-in"><form className="row gap" onSubmit={(e) => { e.preventDefault(); run(() => post('/api/attendance/qr/checkin', { code }), (r) => `${r.message}${r.subject ? ' — ' + r.subject : ''}`).then(() => setCode('')).catch(() => {}); }}><Input placeholder="Enter the 6-character code shown in class" value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} maxLength={6} /><Btn busy={busy}>Check in</Btn></form></Card>}
      <Card title="Recent periods"><State q={log}>{(rows) => <Table max={60} rows={rows} columns={[{ key: 'date', label: 'Date', render: (r) => fmtDate(r.date) }, { key: 'period', label: 'P' }, { key: 'subject', label: 'Subject' }, { key: 'present', label: '', render: (r) => <Badge tone={r.present ? 'green' : 'red'}>{r.present ? 'Present' : 'Absent'}</Badge> }]} />}</State></Card>
    </div>
  );
}

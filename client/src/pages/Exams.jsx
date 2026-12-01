import React, { useState } from 'react';
import { useAuth, isStudentSide, Link } from '../ctx.jsx';
import { post, put, get } from '../api.js';
import { useApi, State, Card, Badge, Table, Btn, Modal, Field, Input, Select, Tabs, Stat, fmtDate, inr, statusTone, useAction, printArea, cls } from '../ui.jsx';

export default function Exams() {
  const { user } = useAuth();
  return isStudentSide(user.role) ? <StudentExams user={user} /> : <StaffExams role={user.role} />;
}

export function HallTicket({ examId, studentId, onClose }) {
  const q = useApi(`/api/exams/${examId}/hallticket/${studentId}`);
  return (
    <Modal title="Hall ticket" onClose={onClose} wide>
      <State q={q}>{(h) => (
        <>
          <div id="hallticket" className="doc">
            <div className="doc-h"><img className="doc-logo" src="/mrv-logo.png" alt="Malla Reddy Vishwavidyapeeth" /><div><b>{h.institution}</b><div>{h.exam}</div><div className="small">HALL TICKET</div></div></div>
            <div className="row gap"><div className="photo">{h.student.photoInitials}</div>
              <dl className="dl"><dt>Name</dt><dd>{h.student.name}</dd><dt>Roll No</dt><dd>{h.student.rollNo}</dd><dt>Programme</dt><dd>{h.student.programme}</dd><dt>Section</dt><dd>{h.student.section}</dd></dl></div>
            <table className="tbl"><thead><tr><th>Date</th><th>Session</th><th>Code</th><th>Subject</th><th>Seat</th><th>Invigilator sign</th></tr></thead>
              <tbody>{h.subjects.map((s) => <tr key={s.subjectId}><td>{fmtDate(s.date)}</td><td>{s.session === 'FN' ? '10:00–13:00' : '14:00–17:00'}</td><td>{s.code}</td><td>{s.subject}</td><td>{s.seat?.seatNo || 'TBA'}</td><td /></tr>)}</tbody></table>
            <div className="row between small mt"><span>Verification code: <b>{h.verifyCode}</b></span><span>Issued {new Date(h.issuedAt).toLocaleString('en-IN')}</span><span>Controller of Examinations</span></div>
          </div>
          <div className="row end mt"><Btn onClick={() => printArea('hallticket')}>Print / Save PDF</Btn></div>
        </>
      )}</State>
    </Modal>
  );
}

function StudentExams({ user }) {
  const q = useApi('/api/exams');
  const res = useApi(`/api/results/student/${user.studentId}`);
  const [ticket, setTicket] = useState(null);
  const [run, busy] = useAction();
  const backlogs = res.data?.backlogs || [];
  return (
    <State q={q} empty="No examinations.">{(list) => (
      <div className="stack">
        {list.map((e) => (
          <Card key={e.id} title={<>{e.name} <Badge tone={statusTone[e.status]}>{e.status}</Badge> {e.type === 'supplementary' && <Badge tone="amber">Supplementary</Badge>}</>}
            actions={e.status !== 'published' && (e.type === 'regular' || e.registration) && (e.eligibility?.eligible ? <Btn small onClick={() => setTicket(e.id)}>Hall ticket</Btn> : <Badge tone="red">Hall ticket withheld</Badge>)}>
            {e.status !== 'published' && e.eligibility && !e.eligibility.eligible && (e.type === 'regular' || e.registration) && <div className="alert err">{e.eligibility.reasons.join(' · ')} {e.eligibility.reasons.some((r) => /fee/i.test(r)) && <Link to="/fees">Pay now →</Link>}</div>}
            {e.type === 'supplementary' && !e.registration && e.status === 'scheduled' && (backlogs.length ? <div className="alert ok row between">You have {backlogs.length} backlog(s): {backlogs.map((b) => b.code).join(', ')} (₹{e.feePerSubject} per subject) {user.role === 'student' && <Btn small busy={busy} onClick={() => run(() => post(`/api/exams/${e.id}/register`, {}), 'Registered — pay the fee from Finance to get your hall ticket').then(q.reload).catch(() => {})}>Register</Btn>}</div> : <p className="muted">No backlogs — registration not required.</p>)}
            {e.registration && <p>Registered for {e.registration.subjectIds.length} subject(s) · Fee {inr(e.registration.fee)} · {e.registration.paid ? <Badge tone="green">Paid</Badge> : <Link to="/fees">Pay fee →</Link>}</p>}
            <Table rows={e.type === 'supplementary' && e.registration ? e.schedule.filter((s) => e.registration.subjectIds.includes(s.subjectId)) : e.type === 'supplementary' ? [] : e.schedule} columns={[{ key: 'date', label: 'Date', render: (r) => fmtDate(r.date) }, { key: 'session', label: 'Session' }, { key: 'code', label: 'Code' }, { key: 'subject', label: 'Subject' }]} empty="Register to see your timetable." />
          </Card>
        ))}
        {ticket && <HallTicket examId={ticket} studentId={user.studentId} onClose={() => setTicket(null)} />}
      </div>
    )}</State>
  );
}

function StaffExams({ role }) {
  const q = useApi('/api/exams');
  const [sel, setSel] = useState(null);
  const [create, setCreate] = useState(false);
  const [run, busy] = useAction();
  const admin = ['admin', 'principal', 'examcell'].includes(role);
  return (
    <State q={q}>{(list) => {
      const ex = list.find((e) => e.id === sel) || list.find((e) => e.status !== 'published') || list[0];
      return (
        <div className="stack">
          <div className="row gap wrap">
            {list.map((e) => <button key={e.id} className={cls('exam-pill', ex?.id === e.id && 'on')} onClick={() => setSel(e.id)}><b>{e.name}</b><small><Badge tone={statusTone[e.status]}>{e.status}</Badge> {e.type} · {e.students} students</small></button>)}
            {admin && <Btn kind="ghost" onClick={() => setCreate(true)}>+ New exam</Btn>}
          </div>
          {ex && <ExamDetail key={ex.id} ex={ex} admin={admin} role={role} reload={q.reload} onSupp={() => run(() => post(`/api/exams/${ex.id}/supplementary`, {}), 'Supplementary exam created').then(q.reload).catch(() => {})} busy={busy} />}
          {create && <CreateExam onClose={() => { setCreate(false); q.reload(); }} />}
        </div>
      );
    }}</State>
  );
}

function ExamDetail({ ex, admin, role, reload, onSupp, busy }) {
  const [tab, setTab] = useState(ex.status === 'published' ? 'schedule' : 'eligibility');
  const tabs = [{ value: 'schedule', label: 'Schedule' }, { value: 'eligibility', label: 'Eligibility & hall tickets' }, { value: 'fees', label: 'Exam fees' }, { value: 'seating', label: 'Seating' }].filter((t) => (ex.status === 'published' ? t.value === 'schedule' : role === 'accounts' ? t.value === 'fees' : role === 'hod' ? ['schedule', 'eligibility'].includes(t.value) : true));
  return (
    <Card title={ex.name} actions={admin && ex.status === 'published' && ex.type === 'regular' && <Btn small kind="ghost" busy={busy} onClick={onSupp}>Create supplementary exam</Btn>}>
      <Tabs value={tab} onChange={setTab} tabs={tabs} />
      <div className="mt">
        {tab === 'schedule' && <Schedule ex={ex} admin={admin} reload={reload} />}
        {tab === 'eligibility' && <Eligibility ex={ex} admin={admin} />}
        {tab === 'fees' && <ExamFees ex={ex} />}
        {tab === 'seating' && <Seating ex={ex} admin={admin} />}
      </div>
    </Card>
  );
}

function Schedule({ ex, admin, reload }) {
  const [run] = useAction();
  const editable = admin && ex.status !== 'published';
  return <Table rows={ex.schedule} columns={[
    { key: 'date', label: 'Date', sortValue: (r) => r.date, render: (r) => (editable ? <Input type="date" defaultValue={r.date} onBlur={(e) => e.target.value !== r.date && run(() => put(`/api/exams/${ex.id}/schedule`, { subjectId: r.subjectId, date: e.target.value, session: r.session }), 'Rescheduled').then(reload).catch(() => { e.target.value = r.date; })} /> : fmtDate(r.date)) },
    { key: 'session', label: 'Session', render: (r) => (editable ? <Select value={r.session} onChange={(e) => run(() => put(`/api/exams/${ex.id}/schedule`, { subjectId: r.subjectId, date: r.date, session: e.target.value }), 'Session changed').then(reload).catch(() => {})} options={['FN', 'AN']} /> : r.session) },
    { key: 'code', label: 'Code' }, { key: 'subject', label: 'Subject' }, { key: 'section', label: 'Section' },
  ]} />;
}

function Eligibility({ ex, admin }) {
  const q = useApi(`/api/exams/${ex.id}/eligibility`);
  const [f, setF] = useState('blocked');
  const [ticket, setTicket] = useState(null);
  const [run] = useAction();
  return (
    <State q={q}>{(rows) => {
      const blocked = rows.filter((r) => !r.eligible);
      return (<>
        <div className="grid4"><Stat label="Candidates" value={rows.length} /><Stat label="Eligible" value={rows.length - blocked.length} tone="green" /><Stat label="Needs condonation" value={rows.filter((r) => r.attendance.status === 'condonation' && !r.condoned).length} tone="amber" /><Stat label="Detained" value={rows.filter((r) => r.attendance.status === 'detained').length} tone="red" /></div>
        <div className="row between mt"><Tabs value={f} onChange={setF} tabs={[{ value: 'blocked', label: 'Withheld', count: blocked.length }, { value: 'all', label: 'All' }]} /></div>
        <Table rows={f === 'blocked' ? blocked : rows} columns={[
          { key: 'rollNo', label: 'Roll No' }, { key: 'name', label: 'Name' }, { key: 'section', label: 'Section' },
          { key: 'att', label: 'Attendance', render: (r) => <Badge tone={statusTone[r.attendance.status]}>{r.attendance.pct}%{r.condoned ? ' · condoned' : ''}</Badge> },
          { key: 'reasons', label: 'Status', render: (r) => (r.eligible ? <Badge tone="green">Eligible</Badge> : <span className="small red-t">{r.reasons.join('; ')}</span>) },
          { key: 'a', label: '', sortable: false, render: (r) => <div className="row gap">
            {admin && r.attendance.status === 'condonation' && !r.condoned && <Btn small kind="ghost" onClick={() => run(() => post(`/api/exams/${ex.id}/condone`, { studentId: r.id }), (x) => x.note).then(q.reload).catch(() => {})}>Condone</Btn>}
            {r.eligible && <Btn small kind="ghost" onClick={() => setTicket(r.id)}>Hall ticket</Btn>}
          </div> },
        ]} />
        {ticket && <HallTicket examId={ex.id} studentId={ticket} onClose={() => setTicket(null)} />}
      </>);
    }}</State>
  );
}

function ExamFees({ ex }) {
  const q = useApi(`/api/exams/${ex.id}/fees`);
  return <State q={q}>{(rows) => (<>
    <div className="grid4"><Stat label="Paid" value={rows.filter((r) => r.status === 'paid').length} tone="green" /><Stat label="Pending" value={rows.filter((r) => r.status === 'pending').length} tone="amber" /><Stat label="Collected" value={inr(rows.reduce((a, r) => a + r.paid, 0))} /><Stat label="Outstanding" value={inr(rows.reduce((a, r) => a + r.amount - r.paid, 0))} /></div>
    <Table rows={rows} columns={[{ key: 'rollNo', label: 'Roll No' }, { key: 'name', label: 'Name' }, { key: 'section', label: 'Section' }, { key: 'amount', label: 'Fee', num: true, render: (r) => inr(r.amount) }, { key: 'status', label: 'Status', render: (r) => <Badge tone={r.status === 'paid' ? 'green' : r.status === 'pending' ? 'amber' : 'grey'}>{r.status}</Badge> }]} />
  </>)}</State>;
}

function Seating({ ex, admin }) {
  const slots = [...new Map(ex.schedule.map((s) => [`${s.date}|${s.session}`, s])).values()].sort((a, b) => a.date.localeCompare(b.date));
  const [slot, setSlot] = useState(slots[0] ? `${slots[0].date}|${slots[0].session}` : '');
  const [date, session] = slot.split('|');
  const q = useApi(slot ? `/api/exams/${ex.id}/seating?date=${date}&session=${session}` : null);
  const [run, busy] = useAction();
  return (
    <div className="stack">
      <div className="row gap wrap">
        <Select value={slot} onChange={(e) => setSlot(e.target.value)} options={slots.map((s) => ({ value: `${s.date}|${s.session}`, label: `${fmtDate(s.date)} · ${s.session}` }))} />
        {admin && <Btn busy={busy} onClick={() => run(() => post(`/api/exams/${ex.id}/seating`, { date, session }), (r) => `Seated ${r.seated} candidates${r.excludedIneligible ? ` · ${r.excludedIneligible} withheld students excluded` : ''}`).then(q.reload).catch(() => {})}>Generate seating</Btn>}
        <span className="muted small">Candidates from different papers are interleaved so neighbours never write the same paper.</span>
      </div>
      <State q={q}>{(d) => d.halls.every((h) => !h.seats.length) ? <p className="muted">No seating generated for this session yet.</p> : (
        <div className="grid2">{d.halls.filter((h) => h.seats.length).map((h) => (
          <Card key={h.id} title={`${h.name} · ${h.block}`} actions={<Badge>{h.seats.length}/{h.rows * h.cols}</Badge>}>
            <div className="seat-grid" style={{ gridTemplateColumns: `repeat(${h.cols}, 1fr)` }}>
              {Array.from({ length: h.rows * h.cols }).map((_, i) => { const s = h.seats.find((x) => (x.row - 1) * h.cols + x.col - 1 === i); return <div key={i} className={cls('seat', s && 'on')} title={s ? `${s.seatNo} ${s.rollNo} ${s.code}` : 'Empty'}>{s ? <><b>{s.rollNo.slice(-5)}</b><small>{s.code}</small></> : ''}</div>; })}
            </div>
          </Card>
        ))}</div>
      )}</State>
    </div>
  );
}

function CreateExam({ onClose }) {
  const setup = useApi('/api/setup');
  const [f, setF] = useState({ name: 'Mid-term Examinations II — 2026', startDate: '', sectionIds: [] });
  const [run, busy] = useAction();
  return (
    <Modal title="Schedule examination" onClose={onClose}>
      <State q={setup}>{(s) => (
        <form className="stack" onSubmit={(e) => { e.preventDefault(); run(() => post('/api/exams', f), 'Exam scheduled — papers auto-spaced every 2 days').then(onClose).catch(() => {}); }}>
          <Field label="Exam name"><Input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} required /></Field>
          <Field label="Start date"><Input type="date" value={f.startDate} onChange={(e) => setF({ ...f, startDate: e.target.value })} required /></Field>
          <Field label="Sections">{s.sections.map((x) => <label key={x.id} className="row gap"><input type="checkbox" checked={f.sectionIds.includes(x.id)} onChange={(e) => setF({ ...f, sectionIds: e.target.checked ? [...f.sectionIds, x.id] : f.sectionIds.filter((y) => y !== x.id) })} />{x.label}</label>)}</Field>
          <Btn busy={busy} disabled={!f.sectionIds.length}>Create</Btn>
        </form>
      )}</State>
    </Modal>
  );
}

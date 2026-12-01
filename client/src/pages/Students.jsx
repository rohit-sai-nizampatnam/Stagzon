import React, { useState } from 'react';
import { useAuth } from '../ctx.jsx';
import { post, put } from '../api.js';
import { useApi, State, Card, Badge, Table, Btn, Modal, Field, Input, Select, Tabs, Stat, Meter, inr, fmtDate, pctTone, statusTone, useAction } from '../ui.jsx';

export default function Students() {
  const { user } = useAuth();
  const admin = ['admin', 'principal'].includes(user.role);
  const [tab, setTab] = useState('list');
  return (
    <div className="stack">
      {admin && <Tabs value={tab} onChange={setTab} tabs={[{ value: 'list', label: 'Student records' }, { value: 'admissions', label: 'Admissions' }, { value: 'faculty', label: 'Faculty' }]} />}
      {tab === 'list' && <StudentList admin={admin} />}
      {tab === 'admissions' && <Admissions />}
      {tab === 'faculty' && <FacultyList />}
    </div>
  );
}

function StudentList({ admin }) {
  const [q, setQ] = useState('');
  const [sec, setSec] = useState('');
  const setup = useApi('/api/setup');
  const list = useApi(`/api/students?q=${encodeURIComponent(q)}&sectionId=${sec}`);
  const [open, setOpen] = useState(null);
  const [add, setAdd] = useState(false);
  const [imp, setImp] = useState(false);
  const sections = setup.data?.sections || [];
  return (
    <Card title="Students" actions={<>
      <Input placeholder="Search name, roll no, phone" value={q} onChange={(e) => setQ(e.target.value)} style={{ width: 230 }} />
      <Select value={sec} onChange={(e) => setSec(e.target.value)} placeholder="All sections" options={sections.map((s) => ({ value: s.id, label: s.label }))} />
      {admin && <Btn small onClick={() => setAdd(true)}>+ Add</Btn>}
      {admin && <Btn small kind="ghost" onClick={() => setImp(true)}>Import CSV</Btn>}
    </>}>
      <State q={list} empty="No students match.">{(rows) => <Table onRow={(r) => setOpen(r.id)} rows={rows} columns={[
        { key: 'rollNo', label: 'Roll No' }, { key: 'name', label: 'Name' }, { key: 'section', label: 'Section' },
        { key: 'attendance', label: 'Attendance', num: true, render: (r) => <span className={`${pctTone(r.attendance)}-t`}>{r.attendance}%</span> },
        { key: 'feeDue', label: 'Fee due', num: true, render: (r) => (r.feeDue ? inr(r.feeDue) : <Badge tone="green">Clear</Badge>) },
        { key: 'tags', label: '', sortable: false, render: (r) => <>{r.hostel && <Badge tone="blue">Hostel</Badge>} {r.transport && <Badge>Bus</Badge>}</> },
      ]} />}</State>
      {open && <Profile id={open} onClose={() => setOpen(null)} admin={admin} />}
      {add && <AddStudent sections={sections} onClose={() => { setAdd(false); list.reload(); }} />}
      {imp && <ImportCsv sections={sections} onClose={() => { setImp(false); list.reload(); }} />}
    </Card>
  );
}

export function Profile({ id, onClose, admin }) {
  const q = useApi(`/api/students/${id}`);
  const [tab, setTab] = useState('overview');
  const [run] = useAction();
  return (
    <Modal title="Student profile" onClose={onClose} wide>
      <State q={q}>{(s) => (
        <div className="stack">
          <div className="row gap"><div className="av lg">{s.name.split(' ').map((x) => x[0]).join('')}</div><div><h3 style={{ margin: 0 }}>{s.name}</h3><div className="muted">{s.rollNo} · {s.section} · {s.department}</div></div></div>
          <Tabs value={tab} onChange={setTab} tabs={[{ value: 'overview', label: 'Overview' }, { value: 'academics', label: 'Attendance & results' }, { value: 'fees', label: 'Fees' }, { value: 'docs', label: 'Documents' }]} />
          {tab === 'overview' && <div className="grid2">
            <dl className="dl">{[['Gender', s.gender], ['Date of birth', fmtDate(s.dob)], ['Category', s.category], ['Mobile', s.phone], ['Email', s.email], ['Parent', `${s.parentName} · ${s.parentPhone}`], ['Address', s.address], ['Admission year', s.admissionYear]].map(([k, v]) => <React.Fragment key={k}><dt>{k}</dt><dd>{v || '—'}</dd></React.Fragment>)}</dl>
            <div className="stack">
              <Stat label="Attendance" value={`${s.attendance.pct}%`} tone={pctTone(s.attendance.pct)} sub={s.attendance.status} />
              <Stat label="CGPA" value={s.results.cgpa ?? '—'} sub={`${s.results.backlogs.length} backlog(s)`} />
              <div className="muted">Hostel: {s.hostel ? `${s.hostel.block} ${s.hostel.room}` : 'Day scholar'} · Transport: {s.transportInfo ? `${s.transportInfo.route} (${s.transportInfo.cardNo})` : '—'}</div>
            </div>
          </div>}
          {tab === 'academics' && <div className="stack">
            {s.subjectAttendance.map((x) => <div key={x.subjectId} className="meter-row"><span>{x.code} {x.name}</span><Meter value={x.pct} /><b>{x.pct}%</b></div>)}
            {s.results.exams.map((e) => <div key={e.examId}><b>{e.name}</b> — SGPA {e.sgpa}<Table rows={e.subjects} columns={[{ key: 'code', label: 'Code' }, { key: 'name', label: 'Subject' }, { key: 'internal', label: 'Int', num: true }, { key: 'external', label: 'Ext', num: true }, { key: 'grade', label: 'Grade', render: (r) => <Badge tone={r.pass ? 'green' : 'red'}>{r.grade}</Badge> }]} /></div>)}
          </div>}
          {tab === 'fees' && <Table rows={s.invoices} columns={[{ key: 'title', label: 'Invoice' }, { key: 'amount', label: 'Amount', num: true, render: (r) => inr(r.amount) }, { key: 'paid', label: 'Paid', num: true, render: (r) => inr(r.paid) }, { key: 'dueDate', label: 'Due', render: (r) => fmtDate(r.dueDate) }, { key: 'st', label: '', render: (r) => <Badge tone={r.paid >= r.amount ? 'green' : 'red'}>{r.paid >= r.amount ? 'Paid' : `Due ${inr(r.amount - r.paid)}`}</Badge> }]} />}
          {tab === 'docs' && <Table rows={s.documents} columns={[{ key: 'name', label: 'Document' }, { key: 'status', label: 'Status', render: (r) => <Badge tone={{ verified: 'green', issued: 'green', pending: 'amber', requested: 'blue', rejected: 'red' }[r.status] || 'grey'}>{r.status}</Badge> }, ...(admin ? [{ key: 'a', label: '', render: (r) => r.status !== 'verified' && r.status !== 'issued' && <Btn small kind="ghost" onClick={() => run(() => put(`/api/students/${s.id}/documents`, { name: r.name, status: r.status === 'requested' ? 'issued' : 'verified' }), 'Updated').then(q.reload)}>{r.status === 'requested' ? 'Issue' : 'Verify'}</Btn> }] : [])]} />}
        </div>
      )}</State>
    </Modal>
  );
}

function AddStudent({ sections, onClose }) {
  const [f, setF] = useState({ rollNo: '', name: '', gender: 'M', phone: '', email: '', parentName: '', parentPhone: '', sectionId: sections[0]?.id || '' });
  const [run, busy] = useAction();
  const [err, setErr] = useState('');
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  return (
    <Modal title="Add student" onClose={onClose}>
      <form className="form2" onSubmit={(e) => { e.preventDefault(); setErr(''); run(() => post('/api/students', f), 'Student added — login created with default password').then(onClose).catch((x) => setErr(x.message)); }}>
        <Field label="Roll number"><Input value={f.rollNo} onChange={set('rollNo')} required /></Field>
        <Field label="Full name"><Input value={f.name} onChange={set('name')} required /></Field>
        <Field label="Section"><Select value={f.sectionId} onChange={set('sectionId')} options={sections.map((s) => ({ value: s.id, label: s.label }))} /></Field>
        <Field label="Gender"><Select value={f.gender} onChange={set('gender')} options={[{ value: 'M', label: 'Male' }, { value: 'F', label: 'Female' }, { value: 'O', label: 'Other' }]} /></Field>
        <Field label="Mobile"><Input value={f.phone} onChange={set('phone')} inputMode="numeric" maxLength={10} /></Field>
        <Field label="Email"><Input type="email" value={f.email} onChange={set('email')} /></Field>
        <Field label="Parent name"><Input value={f.parentName} onChange={set('parentName')} /></Field>
        <Field label="Parent mobile"><Input value={f.parentPhone} onChange={set('parentPhone')} inputMode="numeric" maxLength={10} /></Field>
        {err && <div className="alert err span2">{err}</div>}
        <div className="span2 row end"><Btn busy={busy}>Save student</Btn></div>
      </form>
    </Modal>
  );
}

function ImportCsv({ sections, onClose }) {
  const [csv, setCsv] = useState('rollNo,name,gender,phone,email,parentName,parentPhone\nMRV26BDH101,Meera Kapoor,F,9876501234,meera@example.com,Raj Kapoor,9876501200\nMRV26BDH102,Arnav Singh,M,98765,arnav@example.com,,');
  const [sectionId, setSec] = useState(sections[0]?.id || '');
  const [res, setRes] = useState(null);
  const [run, busy] = useAction();
  const go = (dryRun) => run(() => post('/api/students/import', { csv, sectionId, dryRun }), (r) => (dryRun ? `Checked: ${r.results.length - r.failed} ok, ${r.failed} with errors` : `Imported ${r.imported} student(s)`)).then(setRes).catch(() => {});
  const file = (e) => { const fl = e.target.files[0]; if (!fl) return; const rd = new FileReader(); rd.onload = () => setCsv(String(rd.result)); rd.readAsText(fl); };
  return (
    <Modal title="Import students from CSV" onClose={onClose} wide>
      <div className="stack">
        <div className="row gap wrap"><Field label="Section"><Select value={sectionId} onChange={(e) => setSec(e.target.value)} options={sections.map((s) => ({ value: s.id, label: s.label }))} /></Field><Field label="CSV file"><input type="file" accept=".csv,text/csv" onChange={file} /></Field></div>
        <textarea className="input mono" rows={6} value={csv} onChange={(e) => setCsv(e.target.value)} />
        <div className="row gap"><Btn kind="ghost" busy={busy} onClick={() => go(true)}>Validate only</Btn><Btn busy={busy} onClick={() => go(false)}>Import valid rows</Btn></div>
        {res && <Table rows={res.results} columns={[{ key: 'line', label: 'Line' }, { key: 'rollNo', label: 'Roll No' }, { key: 'name', label: 'Name' }, { key: 'ok', label: 'Result', render: (r) => (r.ok ? <Badge tone="green">{res.dryRun ? 'Valid' : 'Imported'}</Badge> : <span className="red-t">{r.errors.join('; ')}</span>) }]} />}
      </div>
    </Modal>
  );
}

function Admissions() {
  const q = useApi('/api/admissions');
  const setup = useApi('/api/setup');
  const [run] = useAction();
  const [admit, setAdmit] = useState(null);
  const move = (a, status, extra = {}) => run(() => put(`/api/admissions/${a.id}`, { status, ...extra }), `Application ${status}`).then(q.reload).catch(() => {});
  return (
    <Card title="Admissions pipeline">
      <State q={q}>{(rows) => (<>
        <div className="grid4">{['applied', 'verified', 'admitted', 'rejected'].map((s) => <Stat key={s} label={s[0].toUpperCase() + s.slice(1)} value={rows.filter((r) => r.status === s).length} />)}</div>
        <Table rows={rows} columns={[
          { key: 'applicationNo', label: 'Application' }, { key: 'name', label: 'Applicant' }, { key: 'programme', label: 'Programme' },
          { key: 'rank', label: 'Rank', num: true }, { key: 'interPct', label: 'Inter %', num: true },
          { key: 'docs', label: 'Docs', render: (r) => <>{r.documents.marksMemo ? '✓' : '✗'} Memo · {r.documents.tc ? '✓' : '✗'} TC</> },
          { key: 'status', label: 'Status', render: (r) => <Badge tone={statusTone[r.status] || 'blue'}>{r.status}</Badge> },
          { key: 'a', label: '', sortable: false, render: (r) => <div className="row gap">
            {r.status === 'applied' && <Btn small kind="ghost" onClick={() => move(r, 'verified', { documents: { marksMemo: true, tc: true, photo: true } })}>Verify docs</Btn>}
            {r.status === 'verified' && <Btn small onClick={() => setAdmit(r)}>Admit</Btn>}
            {['applied', 'verified'].includes(r.status) && <Btn small kind="danger" onClick={() => move(r, 'rejected')}>Reject</Btn>}
          </div> },
        ]} />
      </>)}</State>
      {admit && <AdmitModal a={admit} sections={(setup.data?.sections || []).filter((s) => s.programmeId === admit.programmeId)} onClose={() => { setAdmit(null); q.reload(); }} />}
    </Card>
  );
}

function AdmitModal({ a, sections, onClose }) {
  const [f, setF] = useState({ sectionId: sections[0]?.id || '', rollNo: '' });
  const [run, busy] = useAction();
  return (
    <Modal title={`Admit ${a.name}`} onClose={onClose}>
      <form className="stack" onSubmit={(e) => { e.preventDefault(); run(() => put(`/api/admissions/${a.id}`, { status: 'admitted', ...f }), 'Admitted — student record, login and fee invoice created').then(onClose).catch(() => {}); }}>
        <Field label="Section"><Select value={f.sectionId} onChange={(e) => setF({ ...f, sectionId: e.target.value })} options={sections.map((s) => ({ value: s.id, label: s.label }))} /></Field>
        <Field label="Assign roll number"><Input value={f.rollNo} onChange={(e) => setF({ ...f, rollNo: e.target.value.toUpperCase() })} required placeholder="e.g. MRV26BDH101" /></Field>
        <Btn busy={busy}>Confirm admission</Btn>
      </form>
    </Modal>
  );
}

function FacultyList() {
  const q = useApi('/api/faculty');
  return <Card title="Faculty"><State q={q}>{(rows) => <Table rows={rows} columns={[{ key: 'empId', label: 'Emp ID' }, { key: 'name', label: 'Name' }, { key: 'department', label: 'Dept' }, { key: 'designation', label: 'Designation' }, { key: 'subjects', label: 'Subjects', render: (r) => r.subjects.length }, { key: 'presentDays', label: 'Present (10d)', num: true, render: (r) => `${r.presentDays}/${r.workingDays}` }, { key: 'todayStatus', label: 'Today', render: (r) => <Badge tone={statusTone[r.todayStatus] || 'grey'}>{r.todayStatus}</Badge> }]} />}</State></Card>;
}

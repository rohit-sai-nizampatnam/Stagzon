import React, { useState } from 'react';
import { useAuth } from '../ctx.jsx';
import { post, put } from '../api.js';
import { useApi, State, Card, Badge, Table, Btn, Modal, Field, Input, Select, fmtDate, useAction } from '../ui.jsx';

export default function Courses() {
  const { user } = useAuth();
  const list = useApi('/api/lms/subjects');
  const [sel, setSel] = useState(null);
  return (
    <div className="split">
      <Card title="Subjects" pad={false}>
        <State q={list} empty="No subjects assigned.">{(rows) => <div className="list">{rows.map((s) => <button key={s.id} className={`li ${sel === s.id ? 'on' : ''}`} onClick={() => setSel(s.id)}><b>{s.code} · {s.name}</b><small>{s.section.split('·').slice(-2).join('·')} · {s.faculty}</small><small>{s.contents} materials · {s.assignments} assignments</small></button>)}</div>}</State>
      </Card>
      {sel ? <Subject id={sel} role={user.role} key={sel} /> : <Card><p className="muted">Choose a subject to see course content and assignments.</p></Card>}
    </div>
  );
}

function Subject({ id, role }) {
  const q = useApi(`/api/lms/subjects/${id}`);
  const staff = !['student', 'parent'].includes(role);
  const [addC, setAddC] = useState(false);
  const [addA, setAddA] = useState(false);
  const [submit, setSubmit] = useState(null);
  const [grade, setGrade] = useState(null);
  return (
    <State q={q}>{(s) => (
      <div className="stack">
        <Card title={`${s.code} · ${s.name}`} actions={staff && <Btn small kind="ghost" onClick={() => setAddC(true)}>+ Content</Btn>}>
          {s.content.length ? s.content.map((c) => <div key={c.id} className="content-i"><Badge tone={c.type === 'video' ? 'blue' : 'grey'}>{c.type}</Badge> <b>{c.title}</b> <span className="muted small">{fmtDate(c.createdAt)}</span>{c.url && <a href={c.url} target="_blank" rel="noreferrer"> Open ↗</a>}{c.body && <p>{c.body}</p>}</div>) : <p className="muted">No content uploaded yet.</p>}
        </Card>
        <Card title="Assignments" actions={staff && <Btn small kind="ghost" onClick={() => setAddA(true)}>+ Assignment</Btn>}>
          {s.assignments.map((a) => (
            <div key={a.id} className="asg">
              <div className="row between wrap"><div><b>{a.title}</b><div className="muted small">Due {fmtDate(a.dueDate)} · {a.maxMarks} marks · {a.submitted}/{a.total} submitted</div></div>
                {!staff && (a.mine ? <Badge tone={a.mine.marks != null ? 'green' : 'blue'}>{a.mine.marks != null ? `Graded ${a.mine.marks}/${a.maxMarks}` : `Submitted${a.mine.late ? ' (late)' : ''}`}</Badge> : role === 'student' && <Btn small onClick={() => setSubmit(a)}>Submit</Btn>)}
              </div>
              <p className="small">{a.description}</p>
              {staff && a.submissions?.length > 0 && <Table rows={a.submissions} columns={[{ key: 'rollNo', label: 'Roll No' }, { key: 'name', label: 'Name' }, { key: 'fileName', label: 'File' }, { key: 'submittedAt', label: 'Submitted', render: (r) => fmtDate(r.submittedAt) }, { key: 'marks', label: 'Marks', render: (r) => (r.marks != null ? `${r.marks}/${a.maxMarks}` : <Btn small kind="ghost" onClick={() => setGrade({ ...r, max: a.maxMarks })}>Grade</Btn>) }]} />}
            </div>
          ))}
        </Card>
        {addC && <AddContent subjectId={s.id} onClose={() => { setAddC(false); q.reload(); }} />}
        {addA && <AddAssignment subjectId={s.id} onClose={() => { setAddA(false); q.reload(); }} />}
        {submit && <SubmitModal a={submit} onClose={() => { setSubmit(null); q.reload(); }} />}
        {grade && <GradeModal s={grade} onClose={() => { setGrade(null); q.reload(); }} />}
      </div>
    )}</State>
  );
}

function AddContent({ subjectId, onClose }) {
  const [f, setF] = useState({ subjectId, title: '', type: 'notes', url: '', body: '' });
  const [run, busy] = useAction();
  return <Modal title="Add course content" onClose={onClose}><form className="stack" onSubmit={(e) => { e.preventDefault(); run(() => post('/api/lms/content', f), 'Content published').then(onClose).catch(() => {}); }}>
    <Field label="Title"><Input value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} required /></Field>
    <Field label="Type"><Select value={f.type} onChange={(e) => setF({ ...f, type: e.target.value })} options={['notes', 'video', 'slides', 'link', 'announcement']} /></Field>
    <Field label="Link (optional)"><Input value={f.url} onChange={(e) => setF({ ...f, url: e.target.value })} placeholder="https://…" /></Field>
    <Field label="Description"><textarea className="input" rows={3} value={f.body} onChange={(e) => setF({ ...f, body: e.target.value })} /></Field>
    <Btn busy={busy}>Publish</Btn></form></Modal>;
}

function AddAssignment({ subjectId, onClose }) {
  const [f, setF] = useState({ subjectId, title: '', description: '', dueDate: '', maxMarks: 10 });
  const [run, busy] = useAction();
  return <Modal title="New assignment" onClose={onClose}><form className="stack" onSubmit={(e) => { e.preventDefault(); run(() => post('/api/lms/assignments', f), 'Assignment created').then(onClose).catch(() => {}); }}>
    <Field label="Title"><Input value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} required /></Field>
    <Field label="Instructions"><textarea className="input" rows={3} value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} /></Field>
    <div className="row gap"><Field label="Due date"><Input type="date" value={f.dueDate} onChange={(e) => setF({ ...f, dueDate: e.target.value })} required /></Field><Field label="Max marks"><Input type="number" min="1" value={f.maxMarks} onChange={(e) => setF({ ...f, maxMarks: e.target.value })} /></Field></div>
    <Btn busy={busy}>Create</Btn></form></Modal>;
}

function SubmitModal({ a, onClose }) {
  const [text, setText] = useState('');
  const [file, setFile] = useState(null);
  const [run, busy] = useAction();
  return <Modal title={`Submit: ${a.title}`} onClose={onClose}><form className="stack" onSubmit={(e) => { e.preventDefault(); run(() => post(`/api/lms/assignments/${a.id}/submit`, { text, fileName: file?.name, fileSize: file?.size }), 'Submitted').then(onClose).catch(() => {}); }}>
    <Field label="Your answer"><textarea className="input" rows={6} value={text} onChange={(e) => setText(e.target.value)} /></Field>
    <Field label="Attach file (PDF/DOC, max 2 MB)"><input type="file" accept=".pdf,.doc,.docx,.jpg,.png" onChange={(e) => setFile(e.target.files[0])} /></Field>
    {file && file.size > 2 * 1024 * 1024 && <div className="alert err">File is larger than 2 MB.</div>}
    <Btn busy={busy} disabled={file && file.size > 2 * 1024 * 1024}>Submit assignment</Btn></form></Modal>;
}

function GradeModal({ s, onClose }) {
  const [marks, setMarks] = useState('');
  const [fb, setFb] = useState('');
  const [run, busy] = useAction();
  return <Modal title={`Grade ${s.name}`} onClose={onClose}><form className="stack" onSubmit={(e) => { e.preventDefault(); run(() => put(`/api/lms/submissions/${s.id}`, { marks: Number(marks), feedback: fb }), 'Graded').then(onClose).catch(() => {}); }}>
    <p className="muted">{s.text}</p><Field label={`Marks (0–${s.max})`}><Input type="number" min="0" max={s.max} value={marks} onChange={(e) => setMarks(e.target.value)} required /></Field>
    <Field label="Feedback"><Input value={fb} onChange={(e) => setFb(e.target.value)} /></Field><Btn busy={busy}>Save grade</Btn></form></Modal>;
}

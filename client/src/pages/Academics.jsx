import React, { useState } from 'react';
import { useAuth } from '../ctx.jsx';
import { post, put } from '../api.js';
import { useApi, State, Card, Badge, Table, Btn, Modal, Field, Input, Select, Tabs, Meter, fmtDate, useAction } from '../ui.jsx';

export default function Academics() {
  const { user } = useAuth();
  const [tab, setTab] = useState(user.role === 'student' ? 'curriculum' : 'structure');
  const tabs = [{ value: 'structure', label: 'Programmes & regulations' }, { value: 'curriculum', label: 'Curriculum & coverage' }, { value: 'calendar', label: 'Academic calendar' }].filter((t) => user.role !== 'student' || t.value !== 'structure');
  return <div className="stack"><Tabs value={tab} onChange={setTab} tabs={tabs} />{tab === 'structure' && <Structure admin={['admin', 'principal'].includes(user.role)} />}{tab === 'curriculum' && <Curriculum canEdit={['faculty', 'hod', 'admin'].includes(user.role)} />}{tab === 'calendar' && <Calendar admin={['admin', 'principal'].includes(user.role)} />}</div>;
}

function Structure({ admin }) {
  const q = useApi('/api/setup');
  const [run, busy] = useAction();
  const [add, setAdd] = useState(null);
  const [reg, setReg] = useState(null);
  return (
    <State q={q}>{(s) => (
      <div className="stack">
        <Card title="Regulations">
          <Table rows={s.regulations} columns={[{ key: 'code', label: 'Code' }, { key: 'name', label: 'Name' }, { key: 'minAttendance', label: 'Min attendance %', num: true }, { key: 'condonationMin', label: 'Condonation from %', num: true }, { key: 'internalMax', label: 'Internal max', num: true }, { key: 'externalMax', label: 'External max', num: true }, { key: 'externalPassMin', label: 'Ext. pass', num: true }, { key: 'totalPassMin', label: 'Pass %', num: true }, ...(admin ? [{ key: 'e', label: '', render: (r) => <Btn small kind="ghost" onClick={() => setReg({ ...r })}>Edit</Btn> }] : [])]} />
          <p className="muted small">Grades: {s.regulations[0].grades.map((g) => `${g.grade} ≥ ${g.min}%`).join(' · ')}. Students below the minimum need condonation; below the condonation limit they are detained.</p>
        </Card>
        <div className="grid2">
          <Card title="Constituent colleges & Schools of Eminence"><Table rows={s.departments} columns={[{ key: 'code', label: 'Code', render: (r) => <><span className="unit-dot" style={{ background: r.color }} />{r.code}</> }, { key: 'name', label: 'Unit', render: (r) => (r.website ? <a href={r.website} target="_blank" rel="noreferrer">{r.name}</a> : r.name) }, { key: 'type', label: 'Type', render: (r) => <Badge tone={r.type === 'school' ? 'blue' : 'grey'}>{r.type === 'school' ? 'School of Eminence' : 'Constituent college'}</Badge> }, { key: 'hod', label: 'Dean / Principal' }]} /></Card>
          <ProgrammeList s={s} admin={admin} onAdd={() => setAdd('programmes')} />
        </div>
        <Card title="Sections" actions={admin && <Btn small kind="ghost" onClick={() => setAdd('sections')}>+ Section</Btn>}><Table rows={s.sections} columns={[{ key: 'label', label: 'Section' }, { key: 'academicYear', label: 'Year' }, { key: 'students', label: 'Students', num: true }]} /></Card>
        <Card title="Subjects (current semester)" actions={admin && <Btn small kind="ghost" onClick={() => setAdd('subjects')}>+ Subject</Btn>}><Table max={60} rows={s.subjects.filter((x) => x.current)} columns={[{ key: 'code', label: 'Code' }, { key: 'name', label: 'Subject' }, { key: 'credits', label: 'Credits', num: true }, { key: 'section', label: 'Section' }, { key: 'faculty', label: 'Faculty' }]} /></Card>
        {add && <AddEntity kind={add} setup={s} onClose={() => { setAdd(null); q.reload(); }} />}
        {reg && <Modal title={`Edit ${reg.code}`} onClose={() => setReg(null)}>
          <form className="form2" onSubmit={(e) => { e.preventDefault(); run(() => put(`/api/setup/regulations/${reg.id}`, reg), 'Regulation updated').then(() => { setReg(null); q.reload(); }).catch(() => {}); }}>
            {['minAttendance', 'condonationMin', 'internalMax', 'externalMax', 'externalPassMin', 'totalPassMin'].map((k) => <Field key={k} label={k.replace(/([A-Z])/g, ' $1')}><Input type="number" value={reg[k]} onChange={(e) => setReg({ ...reg, [k]: e.target.value })} /></Field>)}
            <div className="span2 row end"><Btn busy={busy}>Save</Btn></div>
          </form>
        </Modal>}
      </div>
    )}</State>
  );
}

function ProgrammeList({ s, admin, onAdd }) {
  const [f, setF] = useState({ unit: '', q: '' });
  const list = s.programmes.filter((p) => (!f.unit || p.deptId === f.unit) && (!f.q || p.name.toLowerCase().includes(f.q.toLowerCase())));
  const unit = (id) => s.departments.find((d) => d.id === id)?.code;
  return (
    <Card title={`Programmes (${s.programmes.length})`} actions={<><Input placeholder="Search" value={f.q} onChange={(e) => setF({ ...f, q: e.target.value })} style={{ width: 140 }} /><Select value={f.unit} onChange={(e) => setF({ ...f, unit: e.target.value })} placeholder="All units" options={s.departments.map((d) => ({ value: d.id, label: d.code }))} />{admin && <Btn small kind="ghost" onClick={onAdd}>+ Programme</Btn>}</>}>
      <Table max={80} rows={list} columns={[{ key: 'unit', label: 'Unit', render: (r) => unit(r.deptId), sortValue: (r) => unit(r.deptId) }, { key: 'name', label: 'Programme' }, { key: 'level', label: 'Level' }, { key: 'intake', label: 'Intake', num: true, render: (r) => r.intake ?? '—' }, { key: 'duration', label: 'Duration' }]} />
    </Card>
  );
}

function AddEntity({ kind, setup, onClose }) {
  const init = { programmes: { code: '', name: '', deptId: setup.departments[0].id, durationYears: 4, annualFee: 90000 }, sections: { programmeId: setup.programmes[0].id, year: 1, sem: 1, name: 'B' }, subjects: { code: '', name: '', credits: 3, sectionId: setup.sections[0].id, facultyId: '' } }[kind];
  const [f, setF] = useState(init);
  const fac = useApi(kind === 'subjects' ? '/api/faculty' : null);
  const [run, busy] = useAction();
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  return (
    <Modal title={`Add ${kind.slice(0, -1)}`} onClose={onClose}>
      <form className="form2" onSubmit={(e) => { e.preventDefault(); run(() => post(`/api/setup/${kind}`, f), 'Saved').then(onClose).catch(() => {}); }}>
        {kind === 'programmes' && <><Field label="Code"><Input value={f.code} onChange={set('code')} required /></Field><Field label="Name"><Input value={f.name} onChange={set('name')} required /></Field><Field label="Department"><Select value={f.deptId} onChange={set('deptId')} options={setup.departments.map((d) => ({ value: d.id, label: d.name }))} /></Field><Field label="Annual tuition (₹)"><Input type="number" value={f.annualFee} onChange={set('annualFee')} /></Field></>}
        {kind === 'sections' && <><Field label="Programme"><Select value={f.programmeId} onChange={set('programmeId')} options={setup.programmes.map((d) => ({ value: d.id, label: d.name }))} /></Field><Field label="Year"><Input type="number" min="1" max="5" value={f.year} onChange={set('year')} /></Field><Field label="Semester"><Input type="number" min="1" max="10" value={f.sem} onChange={set('sem')} /></Field><Field label="Section name"><Input value={f.name} onChange={set('name')} required /></Field></>}
        {kind === 'subjects' && <><Field label="Code"><Input value={f.code} onChange={set('code')} required /></Field><Field label="Name"><Input value={f.name} onChange={set('name')} required /></Field><Field label="Credits"><Input type="number" value={f.credits} onChange={set('credits')} /></Field><Field label="Section"><Select value={f.sectionId} onChange={set('sectionId')} options={setup.sections.map((d) => ({ value: d.id, label: d.label }))} /></Field><Field label="Faculty"><Select value={f.facultyId} onChange={set('facultyId')} placeholder="Choose faculty" options={(fac.data || []).map((x) => ({ value: x.id, label: `${x.name} (${x.department})` }))} required /></Field></>}
        <div className="span2 row end"><Btn busy={busy}>Save</Btn></div>
      </form>
    </Modal>
  );
}

function Curriculum({ canEdit }) {
  const q = useApi('/api/academics/curriculum');
  const [open, setOpen] = useState(null);
  const [run] = useAction();
  return (
    <Card title="Curriculum & syllabus coverage">
      <State q={q} empty="No subjects.">{(rows) => (
        <div className="stack">
          {rows.map((s) => (
            <div key={s.id} className="cur">
              <div className="row between click" onClick={() => setOpen(open === s.id ? null : s.id)}>
                <div><b>{s.code} · {s.name}</b><div className="muted small">{s.section} · {s.faculty} · {s.credits} credits</div></div>
                <div className="row gap" style={{ minWidth: 220 }}><Meter value={s.coverage} tone={s.coverage >= 60 ? 'green' : 'amber'} /><b>{s.coverage}%</b></div>
              </div>
              {open === s.id && <ul className="units">{s.syllabus.map((u) => <li key={u.unit}><label className="row gap"><input type="checkbox" checked={u.covered} disabled={!canEdit} onChange={(e) => run(() => put(`/api/academics/curriculum/${s.id}/${u.unit}`, { covered: e.target.checked }), 'Coverage updated').then(q.reload).catch(() => {})} />{u.title} <span className="muted">({u.hours} hrs)</span></label></li>)}</ul>}
            </div>
          ))}
        </div>
      )}</State>
    </Card>
  );
}

function Calendar({ admin }) {
  const q = useApi('/api/academics/calendar');
  const [f, setF] = useState({ title: '', date: '', type: 'academic' });
  const [run, busy] = useAction();
  const tone = { exam: 'blue', holiday: 'amber', academic: 'green' };
  return (
    <Card title="Academic calendar 2026-27">
      <State q={q}>{(rows) => <Table rows={rows} columns={[{ key: 'date', label: 'Date', render: (r) => `${fmtDate(r.date)}${r.endDate ? ' – ' + fmtDate(r.endDate) : ''}` }, { key: 'title', label: 'Event' }, { key: 'type', label: 'Type', render: (r) => <Badge tone={tone[r.type]}>{r.type}</Badge> }]} />}</State>
      {admin && <form className="row gap wrap mt" onSubmit={(e) => { e.preventDefault(); run(() => post('/api/academics/calendar', f), 'Event added').then(() => { setF({ title: '', date: '', type: 'academic' }); q.reload(); }).catch(() => {}); }}>
        <Input placeholder="Event title" value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} required /><Input type="date" value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} required /><Select value={f.type} onChange={(e) => setF({ ...f, type: e.target.value })} options={['academic', 'exam', 'holiday']} /><Btn busy={busy}>Add</Btn>
      </form>}
    </Card>
  );
}

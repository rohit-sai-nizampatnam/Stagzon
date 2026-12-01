import React, { useState } from 'react';
import { useAuth, isStudentSide } from '../ctx.jsx';
import { post } from '../api.js';
import { useApi, State, Card, Badge, Table, Btn, Modal, Field, Select, Tabs, Stat, inr, useAction, printArea, cls } from '../ui.jsx';

export default function Campus() {
  const { user } = useAuth();
  const [tab, setTab] = useState(user.role === 'warden' ? 'hostel' : isStudentSide(user.role) ? 'transport' : 'hostel');
  const tabs = [{ value: 'hostel', label: 'Hostel' }, { value: 'transport', label: 'Transport' }].filter((t) => user.role !== 'warden' || t.value === 'hostel');
  return <div className="stack"><Tabs value={tab} onChange={setTab} tabs={tabs} />{tab === 'hostel' ? (isStudentSide(user.role) ? <MyHostel /> : <Hostel />) : isStudentSide(user.role) ? <MyTransport /> : <Transport />}</div>;
}

function MyHostel() {
  const q = useApi('/api/hostel');
  return <State q={q}>{(d) => d.mine ? <Card title={`${d.mine.block} · Room ${d.mine.number}`}><p>{d.mine.type} · {inr(d.mine.feePerYear)} / year</p><p>Roommates: {d.mine.roommates.join(', ') || 'None yet'}</p></Card> : <Card><p className="muted">You are a day scholar. Contact the warden's office for hostel admission.</p></Card>}</State>;
}

function Hostel() {
  const q = useApi('/api/hostel');
  const students = useApi('/api/students');
  const [alloc, setAlloc] = useState(null);
  const [run] = useAction();
  return (
    <State q={q}>{(d) => (
      <div className="stack">
        <div className="grid4">{d.blocks.map((b) => { const beds = b.rooms.reduce((a, r) => a + r.capacity, 0), occ = b.rooms.reduce((a, r) => a + r.occupants.length, 0); return <Stat key={b.id} label={`${b.name} (${b.gender === 'M' ? 'Boys' : 'Girls'})`} value={`${occ}/${beds}`} sub={`${beds - occ} beds free · Warden ${b.warden}`} />; })}</div>
        {d.blocks.map((b) => (
          <Card key={b.id} title={b.name}>
            <div className="rooms">{b.rooms.map((r) => (
              <div key={r.id} className={cls('room', r.occupants.length >= r.capacity && 'full')}>
                <div className="row between"><b>{r.number}</b><Badge tone={r.occupants.length >= r.capacity ? 'red' : 'green'}>{r.occupants.length}/{r.capacity}</Badge></div>
                <small className="muted">{r.type}</small>
                {r.occupantDetails.map((o) => <div key={o.id} className="row between small">{o.name}<button className="x sm" title="Vacate" onClick={() => window.confirm(`Vacate ${o.name}?`) && run(() => post('/api/hostel/vacate', { studentId: o.id }), 'Vacated').then(q.reload).catch(() => {})}>×</button></div>)}
                {r.occupants.length < r.capacity && <Btn small kind="ghost" onClick={() => setAlloc({ room: r, block: b })}>+ Allot</Btn>}
              </div>
            ))}</div>
          </Card>
        ))}
        {alloc && <Allot {...alloc} students={(students.data || []).filter((s) => !s.hostel && s.gender === alloc.block.gender)} onClose={() => { setAlloc(null); q.reload(); students.reload(); }} />}
      </div>
    )}</State>
  );
}

function Allot({ room, block, students, onClose }) {
  const [sid, setSid] = useState('');
  const [run, busy] = useAction();
  return <Modal title={`Allot ${block.name} · ${room.number}`} onClose={onClose}><form className="stack" onSubmit={(e) => { e.preventDefault(); run(() => post('/api/hostel/allocate', { studentId: sid, roomId: room.id }), 'Room allotted and hostel fee invoice raised').then(onClose).catch(() => {}); }}>
    <Field label="Student" hint="Only students without a room and matching the block are listed. Bus riders must cancel transport first."><Select value={sid} onChange={(e) => setSid(e.target.value)} placeholder="Choose student" options={students.map((s) => ({ value: s.id, label: `${s.rollNo} · ${s.name}${s.transport ? ' (bus)' : ''}` }))} required /></Field>
    <Btn busy={busy}>Allot room</Btn></form></Modal>;
}

function MyTransport() {
  const q = useApi('/api/transport');
  return <State q={q}>{(d) => d.mine ? (
    <div className="stack">
      <div id="tcard" className="tcard">
        <div className="row between"><b>{d.mine.institution}</b><span>TRANSPORT CARD</span></div>
        <div className="tc-no">{d.mine.cardNo}</div>
        <div className="grid2"><div><small>Name</small><b>{d.mine.student.name}</b></div><div><small>Roll No</small><b>{d.mine.student.rollNo}</b></div><div><small>Route</small><b>{d.mine.code} · {d.mine.route}</b></div><div><small>Boarding</small><b>{d.mine.stop?.name} · {d.mine.stop?.time}</b></div><div><small>Bus</small><b>{d.mine.busNo}</b></div><div><small>Valid till</small><b>{d.mine.validTill}</b></div></div>
      </div>
      <div className="row gap"><Btn onClick={() => printArea('tcard')}>Print card</Btn><span className="muted">Driver {d.mine.driver} · {d.mine.driverPhone}</span></div>
    </div>
  ) : <Card><p className="muted">You are not registered for college transport.</p><RouteTable routes={d.routes} /></Card>}</State>;
}

const RouteTable = ({ routes }) => <Table rows={routes} columns={[{ key: 'code', label: 'Route' }, { key: 'name', label: 'Name' }, { key: 'busNo', label: 'Bus' }, { key: 'stops', label: 'Stops', render: (r) => r.stops.map((s) => `${s.name} ${s.time}`).join(' → ') }, { key: 'riders', label: 'Seats', render: (r) => <Badge tone={r.riders >= r.capacity ? 'red' : 'green'}>{r.riders}/{r.capacity}</Badge> }, { key: 'fee', label: 'Fee', num: true, render: (r) => inr(r.fee) }]} />;

function Transport() {
  const q = useApi('/api/transport');
  const students = useApi('/api/students');
  const [assign, setAssign] = useState(false);
  const [open, setOpen] = useState(null);
  return (
    <State q={q}>{(d) => (
      <Card title="Routes" actions={<Btn small onClick={() => setAssign(true)}>Assign student</Btn>}>
        <RouteTable routes={d.routes} />
        <div className="row gap mt">{d.routes.map((r) => <Btn key={r.id} small kind={open === r.id ? 'primary' : 'ghost'} onClick={() => setOpen(open === r.id ? null : r.id)}>{r.code} riders</Btn>)}</div>
        {open && <Table rows={d.routes.find((r) => r.id === open).riderList} columns={[{ key: 'rollNo', label: 'Roll No' }, { key: 'name', label: 'Name' }, { key: 'stop', label: 'Stop' }, { key: 'cardNo', label: 'Card' }]} />}
        {assign && <Assign routes={d.routes} students={(students.data || []).filter((s) => !s.hostel)} onClose={() => { setAssign(false); q.reload(); students.reload(); }} />}
      </Card>
    )}</State>
  );
}

function Assign({ routes, students, onClose }) {
  const [f, setF] = useState({ studentId: '', routeId: routes[0].id, stopId: routes[0].stops[0].id });
  const [run, busy] = useAction();
  const rt = routes.find((r) => r.id === f.routeId);
  return <Modal title="Assign transport" onClose={onClose}><form className="stack" onSubmit={(e) => { e.preventDefault(); run(() => post('/api/transport/assign', f), (r) => `Transport card ${r.cardNo} issued`).then(onClose).catch(() => {}); }}>
    <Field label="Student (day scholars)"><Select value={f.studentId} onChange={(e) => setF({ ...f, studentId: e.target.value })} placeholder="Choose" options={students.map((s) => ({ value: s.id, label: `${s.rollNo} · ${s.name}${s.transport ? ' (change route)' : ''}` }))} required /></Field>
    <Field label="Route"><Select value={f.routeId} onChange={(e) => { const r = routes.find((x) => x.id === e.target.value); setF({ ...f, routeId: r.id, stopId: r.stops[0].id }); }} options={routes.map((r) => ({ value: r.id, label: `${r.code} ${r.name} (${r.riders}/${r.capacity})` }))} /></Field>
    <Field label="Boarding stop"><Select value={f.stopId} onChange={(e) => setF({ ...f, stopId: e.target.value })} options={rt.stops.map((s) => ({ value: s.id, label: `${s.name} · ${s.time}` }))} /></Field>
    <Btn busy={busy}>Assign & issue card</Btn></form></Modal>;
}

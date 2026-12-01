import React, { useState } from 'react';
import { useAuth, isStudentSide } from '../ctx.jsx';
import { post, get, download } from '../api.js';
import { useApi, State, Card, Badge, Table, Btn, Modal, Field, Input, Select, Tabs, Stat, Bars, Line, inr, fmtDate, useAction, printArea } from '../ui.jsx';

export default function Fees() {
  const { user } = useAuth();
  return isStudentSide(user.role) ? <MyFees /> : <FeeDesk />;
}

const tone = { paid: 'green', partial: 'amber', unpaid: 'red' };

function MyFees() {
  const q = useApi('/api/fees/invoices');
  const pays = useApi('/api/fees/payments');
  const [pay, setPay] = useState(null);
  const [rcpt, setRcpt] = useState(null);
  return (
    <div className="stack">
      <State q={q}>{(rows) => {
        const due = rows.reduce((a, r) => a + r.balance, 0);
        return (<>
          <div className="grid4"><Stat label="Total billed" value={inr(rows.reduce((a, r) => a + r.amount, 0))} /><Stat label="Paid" value={inr(rows.reduce((a, r) => a + r.paid, 0))} tone="green" /><Stat label="Balance" value={inr(due)} tone={due ? 'amber' : 'green'} /><Stat label="Overdue" value={inr(rows.filter((r) => r.overdue).reduce((a, r) => a + r.balance, 0))} tone="red" /></div>
          <Card title="Invoices"><Table rows={rows} columns={[
            { key: 'title', label: 'Invoice' }, { key: 'category', label: 'Type', render: (r) => <Badge>{r.category}</Badge> },
            { key: 'amount', label: 'Amount', num: true, render: (r) => inr(r.amount) }, { key: 'balance', label: 'Balance', num: true, render: (r) => inr(r.balance) },
            { key: 'dueDate', label: 'Due', render: (r) => <span className={r.overdue ? 'red-t' : ''}>{fmtDate(r.dueDate)}</span> },
            { key: 'status', label: 'Status', render: (r) => <Badge tone={tone[r.status]}>{r.status}</Badge> },
            { key: 'a', label: '', sortable: false, render: (r) => r.balance > 0 && <Btn small onClick={() => setPay(r)}>Pay online</Btn> },
          ]} /></Card>
        </>);
      }}</State>
      <Card title="Payment history"><State q={pays} empty="No payments yet.">{(rows) => <Table rows={rows} columns={[{ key: 'date', label: 'Date', render: (r) => fmtDate(r.date) }, { key: 'title', label: 'For' }, { key: 'amount', label: 'Amount', num: true, render: (r) => inr(r.amount) }, { key: 'mode', label: 'Mode' }, { key: 'receiptNo', label: 'Receipt', render: (r) => <a href="#" onClick={(e) => { e.preventDefault(); setRcpt(r.id); }}>{r.receiptNo}</a> }]} />}</State></Card>
      {pay && <PayModal inv={pay} online onClose={(p) => { setPay(null); q.reload(); pays.reload(); if (p?.id) setRcpt(p.id); }} />}
      {rcpt && <Receipt id={rcpt} onClose={() => setRcpt(null)} />}
    </div>
  );
}

export function PayModal({ inv, online, onClose }) {
  const [amount, setAmount] = useState(inv.balance);
  const [mode, setMode] = useState(online ? 'UPI' : 'Cash');
  const [upiId, setUpi] = useState('student@okaxis');
  const [key] = useState(() => `${inv.id}-${Date.now()}`); // idempotency key per payment attempt
  const [run, busy] = useAction();
  const [err, setErr] = useState('');
  const submit = (e) => { e.preventDefault(); setErr(''); run(() => post('/api/fees/pay', { invoiceId: inv.id, amount: Number(amount), mode, upiId, idempotencyKey: key }), (p) => `Payment successful · ${p.receiptNo}`).then(onClose).catch((x) => setErr(x.message)); };
  return (
    <Modal title={online ? 'Pay online' : 'Collect payment'} onClose={() => onClose()}>
      <form className="stack" onSubmit={submit}>
        <div><b>{inv.title}</b><div className="muted">{inv.name ? `${inv.rollNo} · ${inv.name} · ` : ''}Balance {inr(inv.balance)}</div></div>
        <Field label="Amount (₹)" hint="Part payments are allowed"><Input type="number" min="1" max={inv.balance} value={amount} onChange={(e) => setAmount(e.target.value)} required /></Field>
        <Field label="Payment mode"><Select value={mode} onChange={(e) => setMode(e.target.value)} options={online ? ['UPI', 'Card', 'Net Banking'] : ['Cash', 'UPI', 'Card', 'DD', 'Cheque', 'Net Banking']} /></Field>
        {mode === 'UPI' && online && <Field label="UPI ID"><Input value={upiId} onChange={(e) => setUpi(e.target.value)} /></Field>}
        {err && <div className="alert err">{err}</div>}
        <Btn busy={busy}>{online ? `Pay ${inr(amount)}` : `Record ${inr(amount)}`}</Btn>
        <p className="muted small">Payments run in test mode until MRV’s payment gateway (Razorpay / PayU) is connected. Double clicks are safe: the same attempt is never charged twice.</p>
      </form>
    </Modal>
  );
}

export function Receipt({ id, onClose }) {
  const q = useApi(`/api/fees/receipts/${id}`);
  return (
    <Modal title="Fee receipt" onClose={onClose}>
      <State q={q}>{(r) => (<>
        <div id="receipt" className="doc">
          <div className="doc-h"><img className="doc-logo" src="/mrv-logo.png" alt="Malla Reddy Vishwavidyapeeth" /><div><b>{r.institution}</b><div>FEE RECEIPT</div></div></div>
          <dl className="dl"><dt>Receipt No</dt><dd>{r.receiptNo}</dd><dt>Date</dt><dd>{fmtDate(r.date)}</dd><dt>Student</dt><dd>{r.student.name} ({r.student.rollNo})</dd><dt>Section</dt><dd>{r.student.section}</dd><dt>Towards</dt><dd>{r.invoice.title}</dd><dt>Amount paid</dt><dd><b>{inr(r.amount)}</b></dd><dt>Mode / Ref</dt><dd>{r.mode} · {r.ref}</dd><dt>Balance</dt><dd>{inr(r.invoice.balance)}</dd></dl>
          <p className="small muted">Computer-generated receipt. No signature required.</p>
        </div>
        <div className="row end mt"><Btn onClick={() => printArea('receipt')}>Print / Save PDF</Btn></div>
      </>)}</State>
    </Modal>
  );
}

function FeeDesk() {
  const [tab, setTab] = useState('summary');
  return <div className="stack"><Tabs value={tab} onChange={setTab} tabs={[{ value: 'summary', label: 'Collections' }, { value: 'invoices', label: 'Invoices & counter' }, { value: 'generate', label: 'Generate invoices' }, { value: 'structure', label: 'Fee structure' }]} />
    {tab === 'summary' && <Summary />}{tab === 'invoices' && <Invoices />}{tab === 'generate' && <Generate />}{tab === 'structure' && <Structure />}</div>;
}

function Summary() {
  const q = useApi('/api/fees/summary');
  const [rcpt, setRcpt] = useState(null);
  return <State q={q}>{(s) => {
    const billed = s.categories.reduce((a, c) => a + c.billed, 0), coll = s.categories.reduce((a, c) => a + c.collected, 0);
    return (<div className="stack">
      <div className="grid4"><Stat label="Billed" value={inr(billed)} /><Stat label="Collected" value={inr(coll)} tone="green" sub={`${Math.round((coll / billed) * 100)}%`} /><Stat label="Outstanding" value={inr(billed - coll)} tone="amber" /><Stat label="Overdue" value={inr(s.categories.reduce((a, c) => a + c.overdue, 0))} tone="red" /></div>
      <div className="grid2">
        <Card title="By fee type"><Table rows={s.categories} columns={[{ key: 'category', label: 'Type' }, { key: 'billed', label: 'Billed', num: true, render: (r) => inr(r.billed) }, { key: 'collected', label: 'Collected', num: true, render: (r) => inr(r.collected) }, { key: 'pct', label: '%', num: true, render: (r) => `${Math.round((r.collected / r.billed) * 100)}%` }, { key: 'overdue', label: 'Overdue', num: true, render: (r) => inr(r.overdue) }]} /></Card>
        <Card title="Department-wise collection"><Bars data={s.byDept.map((d) => ({ label: d.dept, value: Math.round((d.collected / (d.billed || 1)) * 100) }))} format={(v) => `${v}%`} max={100} /></Card>
      </div>
      <Card title="Daily collections (14 days)"><Line data={s.last14} x="date" y="amount" format={(v) => (v ? `${Math.round(v / 1000)}k` : '0')} min={0} /></Card>
      <Card title="Recent payments"><Table rows={s.recent} columns={[{ key: 'date', label: 'Date', render: (r) => fmtDate(r.date) }, { key: 'name', label: 'Student' }, { key: 'amount', label: 'Amount', num: true, render: (r) => inr(r.amount) }, { key: 'mode', label: 'Mode' }, { key: 'receiptNo', label: 'Receipt', render: (r) => <a href="#" onClick={(e) => { e.preventDefault(); setRcpt(r.id); }}>{r.receiptNo}</a> }]} /></Card>
      {rcpt && <Receipt id={rcpt} onClose={() => setRcpt(null)} />}
    </div>);
  }}</State>;
}

function Invoices() {
  const [f, setF] = useState({ status: 'due', category: '', q: '' });
  const q = useApi(`/api/fees/invoices?status=${f.status}&category=${f.category}&q=${encodeURIComponent(f.q)}&limit=300`);
  const [pay, setPay] = useState(null);
  const [rcpt, setRcpt] = useState(null);
  return (
    <Card title="Invoices" actions={<><Input placeholder="Roll no / name" value={f.q} onChange={(e) => setF({ ...f, q: e.target.value })} /><Select value={f.status} onChange={(e) => setF({ ...f, status: e.target.value })} options={[{ value: 'due', label: 'Due' }, { value: 'overdue', label: 'Overdue' }, { value: '', label: 'All' }]} /><Select value={f.category} onChange={(e) => setF({ ...f, category: e.target.value })} placeholder="All types" options={['Tuition', 'Hostel', 'Transport', 'Examination']} /><Btn small kind="ghost" onClick={() => download('/api/reports/export/fees', 'fee-dues.csv').catch(() => {})}>Export</Btn></>}>
      <State q={q} empty="No invoices match.">{(rows) => <Table rows={rows} columns={[{ key: 'rollNo', label: 'Roll No' }, { key: 'name', label: 'Student' }, { key: 'title', label: 'Invoice' }, { key: 'amount', label: 'Amount', num: true, render: (r) => inr(r.amount) }, { key: 'balance', label: 'Balance', num: true, render: (r) => inr(r.balance) }, { key: 'dueDate', label: 'Due', render: (r) => <span className={r.overdue ? 'red-t' : ''}>{fmtDate(r.dueDate)}</span> }, { key: 'status', label: '', render: (r) => <Badge tone={tone[r.status]}>{r.status}</Badge> }, { key: 'a', label: '', sortable: false, render: (r) => r.balance > 0 && <Btn small onClick={() => setPay(r)}>Collect</Btn> }]} />}</State>
      {pay && <PayModal inv={pay} onClose={(p) => { setPay(null); q.reload(); if (p?.id) setRcpt(p.id); }} />}
      {rcpt && <Receipt id={rcpt} onClose={() => setRcpt(null)} />}
    </Card>
  );
}

function Generate() {
  const setup = useApi('/api/setup');
  const [f, setF] = useState({ title: 'Even Semester Tuition Fee 2026-27', amount: 45000, dueDate: '2027-01-31', sectionId: '' });
  const [run, busy] = useAction();
  return (
    <Card title="Bulk invoice generation">
      <form className="form2" onSubmit={(e) => { e.preventDefault(); run(() => post('/api/fees/invoices/generate', f), (r) => `Created ${r.created} invoice(s)${r.skipped ? `, skipped ${r.skipped} duplicates` : ''}`).catch(() => {}); }}>
        <Field label="Invoice title"><Input value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} required /></Field>
        <Field label="Amount (₹)"><Input type="number" value={f.amount} onChange={(e) => setF({ ...f, amount: e.target.value })} required /></Field>
        <Field label="Due date"><Input type="date" value={f.dueDate} onChange={(e) => setF({ ...f, dueDate: e.target.value })} required /></Field>
        <Field label="Section"><Select value={f.sectionId} onChange={(e) => setF({ ...f, sectionId: e.target.value })} placeholder="All active students" options={(setup.data?.sections || []).map((s) => ({ value: s.id, label: s.label }))} /></Field>
        <div className="span2 row end"><Btn busy={busy}>Generate</Btn></div>
      </form>
      <p className="muted small">Re-running with the same title skips students who already have that invoice, so duplicates are impossible.</p>
    </Card>
  );
}

function Structure() {
  const q = useApi('/api/fees/structure');
  const [f, setF] = useState({ q: '', unit: '', level: '' });
  return (
    <Card title="MRV fee structure (fee notification 2025-26)" actions={<a href="https://mrvv.edu.in/wp-content/uploads/2026/06/MRV-FEE-DETAILS.pdf" target="_blank" rel="noreferrer">Official PDF ↗</a>}>
      <State q={q}>{(rows) => {
        const units = [...new Set(rows.map((r) => r.unit))];
        const list = rows.filter((r) => (!f.unit || r.unit === f.unit) && (!f.level || r.level === f.level) && (!f.q || r.programme.toLowerCase().includes(f.q.toLowerCase())));
        return (<>
          <div className="row gap wrap"><Input placeholder="Search programme" value={f.q} onChange={(e) => setF({ ...f, q: e.target.value })} /><Select value={f.unit} onChange={(e) => setF({ ...f, unit: e.target.value })} placeholder="All units" options={units} /><Select value={f.level} onChange={(e) => setF({ ...f, level: e.target.value })} placeholder="All levels" options={['UG', 'PG', 'Integrated', 'Super-speciality', 'PhD', 'Fellowship']} /></div>
          <Table rows={list} columns={[{ key: 'unit', label: 'Unit' }, { key: 'programme', label: 'Programme' }, { key: 'level', label: 'Level' }, { key: 'intake', label: 'Intake', num: true, render: (r) => `${r.intake ?? '—'}${r.nri ? ` + ${r.nri.intake} NRI` : ''}` }, { key: 'duration', label: 'Duration' }, { key: 'tuition', label: 'Tuition / yr', num: true, render: (r) => (r.tuition == null ? 'As notified' : inr(r.tuition)) }, { key: 'misc', label: 'Misc.', num: true, render: (r) => (r.misc ? `${inr(r.misc)} ${r.miscRule === 'yearly' ? '/ yr' : '(1st yr)'}` : '—') }, { key: 'nri', label: 'NRI tuition / yr', num: true, render: (r) => (r.nri ? inr(r.nri.tuition) : '—') }]} />
          <p className="muted small">{list.length} programmes. Hostel and transport rates are set in Hostel & Transport.</p>
        </>);
      }}</State>
    </Card>
  );
}

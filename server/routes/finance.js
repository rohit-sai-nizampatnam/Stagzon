// Module 8: Finance & Fees — tuition, hostel, transport and exam fees, online payments, receipts.
import crypto from 'node:crypto';
import { allow } from '../lib/auth.js';
import { bad, notFound, forbidden } from '../lib/router.js';
import { uid } from '../lib/db.js';
import { feeStatus } from '../lib/academics.js';
import { audit, today, visibleStudents, getStudent, require, sectionLabel } from './_helpers.js';

const FIN = ['admin', 'principal', 'accounts'];
const MODES = ['UPI', 'Card', 'Net Banking', 'Cash', 'DD', 'Cheque'];

const category = (title) => (/hostel/i.test(title) ? 'Hostel' : /transport/i.test(title) ? 'Transport' : /exam|supplementary|condonation/i.test(title) ? 'Examination' : 'Tuition');

function recordPayment(ctx, inv, amount, mode, ref) {
  const { d } = ctx;
  const seq = d.payments.length + 1001;
  const p = { id: uid('pay'), invoiceId: inv.id, studentId: inv.studentId, amount, mode, ref: ref || `TXN${crypto.randomInt(10000000, 99999999)}`, date: today(), receiptNo: `RCPT-${ctx.tenant}-${seq}`, collectedBy: ctx.user.username };
  d.payments.push(p);
  inv.paid += amount;
  // Paying a supplementary invoice confirms the registration
  const reg = d.suppRegistrations.find((r) => r.invoiceId === inv.id);
  if (reg && inv.paid >= inv.amount) reg.paid = true;
  return p;
}

export default function finance(r) {
  r.get('/api/fees/invoices', (ctx) => {
    const { d } = ctx;
    if (!['student', 'parent', ...FIN].includes(ctx.user.role)) throw forbidden();
    const ids = new Set(visibleStudents(ctx).map((s) => s.id));
    let list = d.invoices.filter((i) => ids.has(i.studentId));
    if (ctx.query.studentId) list = list.filter((i) => i.studentId === ctx.query.studentId);
    if (ctx.query.status === 'due') list = list.filter((i) => i.paid < i.amount);
    if (ctx.query.status === 'overdue') list = list.filter((i) => i.paid < i.amount && i.dueDate < today());
    if (ctx.query.category) list = list.filter((i) => category(i.title) === ctx.query.category);
    const q = (ctx.query.q || '').toLowerCase();
    return list.map((i) => {
      const st = d.students.find((s) => s.id === i.studentId);
      return { ...i, category: category(i.title), balance: i.amount - i.paid, status: i.paid >= i.amount ? 'paid' : i.paid > 0 ? 'partial' : 'unpaid', overdue: i.paid < i.amount && i.dueDate < today(), rollNo: st.rollNo, name: st.name, section: sectionLabel(d, st.sectionId) };
    }).filter((i) => !q || i.rollNo.toLowerCase().includes(q) || i.name.toLowerCase().includes(q)).slice(0, Number(ctx.query.limit) || 500);
  });

  r.get('/api/fees/summary', allow(FIN), (ctx) => {
    const { d } = ctx;
    const cats = {};
    for (const i of d.invoices) {
      const c = category(i.title);
      cats[c] = cats[c] || { category: c, billed: 0, collected: 0, overdue: 0 };
      cats[c].billed += i.amount;
      cats[c].collected += i.paid;
      if (i.paid < i.amount && i.dueDate < today()) cats[c].overdue += i.amount - i.paid;
    }
    const byMode = {};
    d.payments.forEach((p) => { byMode[p.mode] = (byMode[p.mode] || 0) + p.amount; });
    const last14 = [...Array(14)].map((_, k) => { const day = new Date(Date.now() + 5.5 * 3600e3 - (13 - k) * 86400e3).toISOString().slice(0, 10); return { date: day, amount: d.payments.filter((p) => p.date === day).reduce((a, p) => a + p.amount, 0) }; });
    const byDept = d.departments.map((dep) => { const ids = new Set(d.students.filter((s) => s.deptId === dep.id).map((s) => s.id)); const inv = d.invoices.filter((i) => ids.has(i.studentId)); return { dept: dep.code, billed: inv.reduce((a, i) => a + i.amount, 0), collected: inv.reduce((a, i) => a + i.paid, 0) }; });
    return { categories: Object.values(cats), byMode, last14, byDept, recent: d.payments.slice(-10).reverse().map((p) => ({ ...p, name: d.students.find((s) => s.id === p.studentId)?.name })) };
  });

  // Official fee structure (MRV fee notification 2025-26)
  r.get('/api/fees/structure', (ctx) => ctx.d.programmes.map((p) => ({ id: p.id, code: p.code, programme: p.name, level: p.level, unit: ctx.d.departments.find((x) => x.id === p.deptId)?.code, intake: p.intake, nri: p.nri, duration: p.duration, tuition: p.annualFee, misc: p.misc, miscRule: p.miscRule, firstYear: p.annualFee == null ? null : p.annualFee + (p.misc || 0) })));

  // Bulk invoice generation (e.g. next semester fee) with duplicate protection
  r.post('/api/fees/invoices/generate', allow(FIN), (ctx) => {
    const { d } = ctx;
    require(ctx.body, ['title', 'amount', 'dueDate']);
    const amount = Number(ctx.body.amount);
    if (!(amount > 0 && amount <= 1000000)) throw bad('Amount must be between ₹1 and ₹10,00,000');
    let studs = d.students.filter((s) => s.status === 'active');
    if (ctx.body.sectionId) studs = studs.filter((s) => s.sectionId === ctx.body.sectionId);
    if (ctx.body.programmeId) studs = studs.filter((s) => s.programmeId === ctx.body.programmeId);
    let created = 0, skipped = 0;
    for (const s of studs) {
      if (d.invoices.some((i) => i.studentId === s.id && i.title === ctx.body.title)) { skipped++; continue; }
      d.invoices.push({ id: uid('inv'), studentId: s.id, title: ctx.body.title, items: [{ name: ctx.body.title, amount }], amount, paid: 0, dueDate: ctx.body.dueDate, createdAt: today() });
      created++;
    }
    audit(ctx, `Generated ${created} invoices "${ctx.body.title}"`);
    return { created, skipped, note: skipped ? `${skipped} student(s) already had this invoice and were skipped` : undefined };
  });

  // Online payment (test gateway — connect Razorpay/PayU for live payments) for students/parents, counter collection for accounts
  r.post('/api/fees/pay', async (ctx) => {
    const { d, user } = ctx;
    require(ctx.body, ['invoiceId', 'amount', 'mode']);
    const inv = d.invoices.find((i) => i.id === ctx.body.invoiceId);
    if (!inv) throw notFound('Invoice not found');
    getStudent(ctx, inv.studentId); // access check
    if (!['student', 'parent', ...FIN].includes(user.role)) throw forbidden();
    // Idempotency: same key within 10 min returns the first receipt (double-click / retry safe)
    const key = ctx.body.idempotencyKey;
    if (key) {
      d._idem = (d._idem || []).filter((x) => x.at > Date.now() - 600000);
      const prev = d._idem.find((x) => x.key === key);
      if (prev) return { ...d.payments.find((p) => p.id === prev.paymentId), duplicate: true };
    }
    const amount = Math.round(Number(ctx.body.amount));
    const balance = inv.amount - inv.paid;
    if (balance <= 0) throw bad('Invoice already fully paid');
    if (!(amount > 0)) throw bad('Enter a valid amount');
    if (amount > balance) throw bad(`Amount exceeds balance of ₹${balance.toLocaleString('en-IN')}`);
    if (!MODES.includes(ctx.body.mode)) throw bad('Unsupported payment mode');
    if (['student', 'parent'].includes(user.role) && ['Cash', 'DD', 'Cheque'].includes(ctx.body.mode)) throw bad('Cash/DD/Cheque are collected at the accounts counter');
    // Simulated gateway: a "FAIL" UPI id exercises the failure path
    if (ctx.body.simulateFailure || /fail/i.test(ctx.body.upiId || '')) {
      audit(ctx, `Payment failed for ${inv.title}`);
      throw bad('Payment declined by the bank. No money was deducted — try again or use another mode.');
    }
    await new Promise((r2) => setTimeout(r2, 400));
    const p = recordPayment(ctx, inv, amount, ctx.body.mode, ctx.body.ref);
    if (key) d._idem.push({ key, paymentId: p.id, at: Date.now() });
    audit(ctx, `Payment ₹${amount} (${p.mode}) ${p.receiptNo}`);
    return p;
  });

  r.get('/api/fees/receipts/:id', (ctx) => {
    const { d } = ctx;
    const p = d.payments.find((x) => x.id === ctx.params.id || x.receiptNo === ctx.params.id);
    if (!p) throw notFound('Receipt not found');
    const st = getStudent(ctx, p.studentId);
    const inv = d.invoices.find((i) => i.id === p.invoiceId);
    return { ...p, institution: d.tenant.name, student: { name: st.name, rollNo: st.rollNo, section: sectionLabel(d, st.sectionId) }, invoice: { title: inv.title, amount: inv.amount, paid: inv.paid, balance: inv.amount - inv.paid } };
  });

  r.get('/api/fees/payments', (ctx) => {
    const ids = new Set(visibleStudents(ctx).map((s) => s.id));
    if (!['student', 'parent', ...FIN].includes(ctx.user.role)) throw forbidden();
    return ctx.d.payments.filter((p) => ids.has(p.studentId)).slice(-300).reverse().map((p) => ({ ...p, name: ctx.d.students.find((s) => s.id === p.studentId)?.name, title: ctx.d.invoices.find((i) => i.id === p.invoiceId)?.title }));
  });

  r.get('/api/fees/student/:id', (ctx) => ({ ...feeStatus(ctx.d, getStudent(ctx, ctx.params.id).id) }));
}

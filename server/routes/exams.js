// Modules 5–7: Examination (schedule, registration, hall tickets, exam fees, seating),
// Evaluation (marks entry, validation, verification) and Results (grades, SGPA/CGPA, grade cards).
import { allow } from '../lib/auth.js';
import { bad, notFound, forbidden, HttpError } from '../lib/router.js';
import { uid } from '../lib/db.js';
import { examEligibility, resultsFor, gradeFor, regulationFor, attendanceStatus } from '../lib/academics.js';
import { audit, today, visibleStudents, getStudent, require, sectionLabel } from './_helpers.js';

const EXAM_ADMIN = ['admin', 'principal', 'examcell'];

const getExam = (ctx) => {
  const ex = ctx.d.exams.find((e) => e.id === ctx.params.id);
  if (!ex) throw notFound('Exam not found');
  return ex;
};

function examStudents(d, ex) {
  if (ex.type === 'supplementary') return d.students.filter((s) => d.suppRegistrations.some((r) => r.examId === ex.id && r.studentId === s.id));
  return d.students.filter((s) => ex.sectionIds.includes(s.sectionId) && s.status === 'active');
}
function subjectStudents(d, ex, subjectId) {
  if (ex.type === 'supplementary') return d.students.filter((s) => d.suppRegistrations.some((r) => r.examId === ex.id && r.studentId === s.id && r.subjectIds.includes(subjectId)));
  const sub = d.subjects.find((s) => s.id === subjectId);
  return d.students.filter((s) => s.sectionId === sub.sectionId && s.status === 'active');
}

function canEnterMarks(ctx, subjectId) {
  const { user, d } = ctx;
  if (EXAM_ADMIN.includes(user.role)) return;
  const sub = d.subjects.find((s) => s.id === subjectId);
  if (user.role === 'faculty' && sub?.facultyId === user.facultyId) return;
  if (user.role === 'hod' && d.sections.find((s) => s.id === sub?.sectionId)?.deptId === user.deptId) return;
  throw forbidden('Only the subject faculty, HOD or exam cell can enter these marks');
}

function validationReport(d, ex) {
  return ex.subjectIds.map((sid) => {
    const sub = d.subjects.find((s) => s.id === sid);
    const studs = subjectStudents(d, ex, sid);
    const rows = d.marks.filter((m) => m.examId === ex.id && m.subjectId === sid);
    const reg = studs[0] ? regulationFor(d, studs[0]) : d.regulations[0];
    const missing = studs.filter((s) => !rows.some((m) => m.studentId === s.id)).length;
    const outOfRange = rows.filter((m) => !m.absent && (m.internal > reg.internalMax || m.external > reg.externalMax || m.internal < 0 || m.external < 0)).length;
    // flag large internal/external mismatches for moderation
    const anomalies = rows.filter((m) => !m.absent && m.internal >= reg.internalMax * 0.9 && m.external <= reg.externalMax * 0.25).length;
    const status = ex.subjectStatus?.[sid] || (rows.length ? 'entered' : 'pending');
    return { subjectId: sid, code: sub?.code, name: sub?.name, section: sectionLabel(d, sub?.sectionId), students: studs.length, entered: rows.length, missing, outOfRange, anomalies, status };
  }).filter((x) => x.students > 0);
}

export default function exams(r) {
  r.get('/api/exams', (ctx) => {
    const { d, user } = ctx;
    let list = d.exams;
    if (['student', 'parent'].includes(user.role)) {
      const st = d.students.find((s) => s.id === user.studentId);
      list = list.filter((e) => e.sectionIds.includes(st.sectionId) || d.suppRegistrations.some((r) => r.examId === e.id && r.studentId === st.id) || (e.type === 'supplementary' && e.status !== 'published'));
      return list.map((e) => ({ ...e, schedule: e.schedule.filter((x) => { const s = d.subjects.find((y) => y.id === x.subjectId); return e.type === 'supplementary' || s?.sectionId === st.sectionId; }).map((x) => ({ ...x, subject: d.subjects.find((y) => y.id === x.subjectId)?.name, code: d.subjects.find((y) => y.id === x.subjectId)?.code })), eligibility: e.status === 'published' ? null : examEligibility(d, e, st), registration: d.suppRegistrations.find((r) => r.examId === e.id && r.studentId === st.id) }));
    }
    return list.map((e) => ({ ...e, students: examStudents(d, e).length, schedule: e.schedule.map((x) => ({ ...x, subject: d.subjects.find((y) => y.id === x.subjectId)?.name, code: d.subjects.find((y) => y.id === x.subjectId)?.code, section: sectionLabel(d, d.subjects.find((y) => y.id === x.subjectId)?.sectionId) })) }));
  });

  r.post('/api/exams', allow(EXAM_ADMIN), (ctx) => {
    const { d } = ctx;
    require(ctx.body, ['name', 'sectionIds', 'startDate']);
    if (ctx.body.startDate < today()) throw bad('Start date cannot be in the past');
    const subs = d.subjects.filter((s) => s.current && ctx.body.sectionIds.includes(s.sectionId));
    if (!subs.length) throw bad('Selected sections have no current subjects');
    const start = new Date(ctx.body.startDate + 'T00:00:00');
    const ex = { id: uid('exm'), name: ctx.body.name, type: 'regular', academicYear: d.tenant.academicYear, sectionIds: ctx.body.sectionIds, subjectIds: subs.map((s) => s.id), status: 'scheduled', feePerSubject: 0, subjectStatus: {},
      schedule: subs.map((s) => { const idx = subs.filter((x) => x.sectionId === s.sectionId).indexOf(s); let dt = new Date(start.getTime() + idx * 2 * 86400000); if (dt.getDay() === 0) dt = new Date(dt.getTime() + 86400000); return { subjectId: s.id, date: dt.toISOString().slice(0, 10), session: 'FN' }; }) };
    d.exams.push(ex);
    audit(ctx, `Created exam ${ex.name}`);
    return ex;
  });

  r.put('/api/exams/:id/schedule', allow(EXAM_ADMIN), (ctx) => {
    const { d } = ctx;
    const ex = getExam(ctx);
    if (ex.status === 'published') throw bad('Published exams cannot be rescheduled');
    const { subjectId, date, session } = ctx.body;
    const row = ex.schedule.find((x) => x.subjectId === subjectId);
    if (!row) throw notFound('Subject not in this exam');
    if (!['FN', 'AN'].includes(session)) throw bad('Session must be FN or AN');
    const sec = d.subjects.find((s) => s.id === subjectId).sectionId;
    const clash = ex.schedule.find((x) => x !== row && x.date === date && x.session === session && d.subjects.find((s) => s.id === x.subjectId)?.sectionId === sec);
    if (clash) throw bad(`Clash: ${d.subjects.find((s) => s.id === clash.subjectId)?.name} is already on ${date} ${session} for this section`);
    if (new Date(date + 'T00:00:00').getDay() === 0) throw bad('Exams cannot be scheduled on Sunday');
    Object.assign(row, { date, session });
    audit(ctx, `Rescheduled ${d.subjects.find((s) => s.id === subjectId)?.code} to ${date} ${session}`);
    return ex.schedule;
  });

  r.post('/api/exams/:id/status', allow(EXAM_ADMIN), (ctx) => {
    const ex = getExam(ctx);
    const flow = { scheduled: ['marks-entry'], 'marks-entry': ['scheduled'], published: [] };
    if (!flow[ex.status]?.includes(ctx.body.status)) throw bad(`Cannot move exam from ${ex.status} to ${ctx.body.status}`);
    ex.status = ctx.body.status;
    audit(ctx, `Exam ${ex.name} → ${ex.status}`);
    return ex;
  });

  // Eligibility list (attendance + fee) and condonation
  r.get('/api/exams/:id/eligibility', (ctx) => {
    const { d } = ctx;
    const ex = getExam(ctx);
    const visible = new Set(visibleStudents(ctx).map((s) => s.id));
    return examStudents(d, ex).filter((s) => visible.has(s.id) && (!ctx.query.sectionId || s.sectionId === ctx.query.sectionId))
      .map((s) => ({ id: s.id, rollNo: s.rollNo, name: s.name, section: sectionLabel(d, s.sectionId), ...examEligibility(d, ex, s) }));
  });
  r.post('/api/exams/:id/condone', allow('examcell', 'principal', 'admin'), (ctx) => {
    const { d } = ctx;
    const ex = getExam(ctx);
    const st = getStudent(ctx, ctx.body.studentId);
    const a = attendanceStatus(d, st);
    if (a.status === 'eligible') throw bad('Student already meets the attendance requirement');
    if (a.status === 'detained') throw bad(`Attendance ${a.pct}% is below the condonation limit (${a.condonationMin}%) — student is detained`);
    if (d.condonations.some((c) => c.studentId === st.id && c.examId === ex.id)) throw bad('Already condoned');
    d.condonations.push({ id: uid('cnd'), studentId: st.id, examId: ex.id, approvedBy: ctx.user.name, at: new Date().toISOString(), reason: ctx.body.reason || 'Medical / genuine reason' });
    // condonation fee
    d.invoices.push({ id: uid('inv'), studentId: st.id, title: 'Attendance Condonation Fee', items: [{ name: 'Condonation Fee', amount: 1000 }], amount: 1000, paid: 0, dueDate: today(), createdAt: today() });
    audit(ctx, `Condoned attendance for ${st.rollNo} (${a.pct}%)`);
    return { ok: true, note: 'Condonation approved. A ₹1,000 condonation fee invoice was raised; it must be paid before the hall ticket is released.' };
  });

  // Exam fee management
  r.get('/api/exams/:id/fees', allow(EXAM_ADMIN.concat('accounts')), (ctx) => {
    const { d } = ctx;
    const ex = getExam(ctx);
    const rx = ex.type === 'supplementary' ? /supplementary/i : /exam fee/i;
    return examStudents(d, ex).map((s) => {
      const inv = d.invoices.find((i) => i.studentId === s.id && rx.test(i.title) && (!i.examId || i.examId === ex.id));
      return { id: s.id, rollNo: s.rollNo, name: s.name, section: sectionLabel(d, s.sectionId), amount: inv?.amount || 0, paid: inv?.paid || 0, status: !inv ? 'not-billed' : inv.paid >= inv.amount ? 'paid' : 'pending' };
    });
  });

  r.get('/api/exams/:id/hallticket/:studentId', (ctx) => {
    const { d } = ctx;
    const ex = getExam(ctx);
    const st = getStudent(ctx, ctx.params.studentId);
    if (ex.status === 'published') throw bad('This exam is already completed');
    const el = examEligibility(d, ex, st);
    if (!el.eligible) throw new HttpError(403, `Hall ticket withheld: ${el.reasons.join('; ')}`, { reasons: el.reasons });
    const seat = d.seating.find((x) => x.examId === ex.id && x.studentId === st.id);
    const subjects = ex.schedule.filter((x) => {
      if (ex.type === 'supplementary') return d.suppRegistrations.find((r) => r.examId === ex.id && r.studentId === st.id)?.subjectIds.includes(x.subjectId);
      return d.subjects.find((s) => s.id === x.subjectId)?.sectionId === st.sectionId;
    }).map((x) => ({ ...x, code: d.subjects.find((s) => s.id === x.subjectId)?.code, subject: d.subjects.find((s) => s.id === x.subjectId)?.name, seat: d.seating.find((y) => y.examId === ex.id && y.studentId === st.id && y.date === x.date && y.session === x.session) }));
    return { institution: d.tenant.name, exam: ex.name, student: { rollNo: st.rollNo, name: st.name, programme: d.programmes.find((p) => p.id === st.programmeId)?.name, section: sectionLabel(d, st.sectionId), photoInitials: st.name.split(' ').map((x) => x[0]).join('') }, subjects, seat, issuedAt: new Date().toISOString(), verifyCode: `${ex.id.slice(-4)}-${st.rollNo}`.toUpperCase() };
  });

  // Seating arrangement: interleave sections so neighbours write different papers
  r.post('/api/exams/:id/seating', allow(EXAM_ADMIN), (ctx) => {
    const { d } = ctx;
    const ex = getExam(ctx);
    require(ctx.body, ['date', 'session']);
    const papers = ex.schedule.filter((x) => x.date === ctx.body.date && x.session === ctx.body.session);
    if (!papers.length) throw bad('No paper is scheduled in this session');
    const queues = papers.map((p) => subjectStudents(d, ex, p.subjectId).filter((s) => examEligibility(d, ex, s).eligible).sort((a, b) => a.rollNo.localeCompare(b.rollNo)).map((s) => ({ s, p })));
    const order = [];
    while (queues.some((q) => q.length)) for (const q of queues) if (q.length) order.push(q.shift());
    const capacity = d.examHalls.reduce((a, h) => a + h.rows * h.cols, 0);
    if (order.length > capacity) throw bad(`Not enough seats: ${order.length} candidates for ${capacity} seats. Add an exam hall.`);
    d.seating = d.seating.filter((x) => !(x.examId === ex.id && x.date === ctx.body.date && x.session === ctx.body.session));
    let i = 0;
    const plan = [];
    for (const h of d.examHalls) {
      for (let rI = 1; rI <= h.rows && i < order.length; rI++) for (let c = 1; c <= h.cols && i < order.length; c++) {
        const { s, p } = order[i++];
        const seat = { id: uid('seat'), examId: ex.id, date: ctx.body.date, session: ctx.body.session, hallId: h.id, hall: h.name, row: rI, col: c, seatNo: `${h.name}-${String.fromCharCode(64 + rI)}${c}`, studentId: s.id, rollNo: s.rollNo, subjectId: p.subjectId, code: d.subjects.find((x) => x.id === p.subjectId)?.code };
        d.seating.push(seat);
        plan.push(seat);
      }
    }
    const excluded = papers.reduce((a, p) => a + subjectStudents(d, ex, p.subjectId).length, 0) - order.length;
    audit(ctx, `Generated seating for ${ctx.body.date} ${ctx.body.session}: ${plan.length} seats`);
    return { seated: plan.length, excludedIneligible: excluded, halls: d.examHalls.map((h) => ({ ...h, seats: plan.filter((x) => x.hallId === h.id) })) };
  });
  r.get('/api/exams/:id/seating', allow(EXAM_ADMIN.concat(['hod', 'faculty'])), (ctx) => {
    const ex = getExam(ctx);
    const seats = ctx.d.seating.filter((x) => x.examId === ex.id && (!ctx.query.date || x.date === ctx.query.date) && (!ctx.query.session || x.session === ctx.query.session));
    return { halls: ctx.d.examHalls.map((h) => ({ ...h, seats: seats.filter((x) => x.hallId === h.id) })) };
  });

  // ---------- Evaluation ----------
  r.get('/api/exams/:id/marks', (ctx) => {
    const { d } = ctx;
    const ex = getExam(ctx);
    const subjectId = ctx.query.subjectId;
    if (!ex.subjectIds.includes(subjectId)) throw bad('Subject not in this exam');
    canEnterMarks(ctx, subjectId);
    const studs = subjectStudents(d, ex, subjectId);
    const reg = studs[0] ? regulationFor(d, studs[0]) : d.regulations[0];
    return {
      status: ex.subjectStatus?.[subjectId] || 'pending', examStatus: ex.status,
      limits: { internalMax: reg.internalMax, externalMax: reg.externalMax, externalPassMin: reg.externalPassMin, totalPassMin: reg.totalPassMin },
      rows: studs.sort((a, b) => a.rollNo.localeCompare(b.rollNo)).map((s) => {
        const m = d.marks.find((x) => x.examId === ex.id && x.subjectId === subjectId && x.studentId === s.id);
        const elig = ex.status !== 'published' ? examEligibility(d, ex, s).eligible : true;
        return { studentId: s.id, rollNo: s.rollNo, name: s.name, internal: m?.internal ?? null, external: m?.external ?? null, absent: m?.absent || false, eligible: elig, ...(m ? gradeFor(reg, m.internal, m.external, m.absent) : {}) };
      }),
    };
  });

  r.post('/api/exams/:id/marks', (ctx) => {
    const { d } = ctx;
    const ex = getExam(ctx);
    require(ctx.body, ['subjectId', 'rows']);
    const { subjectId, rows } = ctx.body;
    canEnterMarks(ctx, subjectId);
    if (ex.status === 'published') throw bad('Results are published; marks are locked');
    if (ex.status === 'scheduled') throw bad('Exam cell has not opened marks entry for this exam yet');
    if (ex.subjectStatus?.[subjectId] === 'verified' && ctx.user.role !== 'examcell') throw bad('Marks already verified by the exam cell and locked');
    const studs = subjectStudents(d, ex, subjectId);
    const reg = studs[0] ? regulationFor(d, studs[0]) : d.regulations[0];
    const errors = [];
    const ids = new Set(studs.map((s) => s.id));
    rows.forEach((row, i) => {
      const roll = d.students.find((s) => s.id === row.studentId)?.rollNo || `row ${i + 1}`;
      if (!ids.has(row.studentId)) return errors.push(`${roll}: not registered for this paper`);
      const iv = row.internal, ev = row.external;
      if (iv === null || iv === '' || !Number.isInteger(Number(iv)) || iv < 0 || iv > reg.internalMax) errors.push(`${roll}: internal must be a whole number 0–${reg.internalMax}`);
      if (!row.absent && (ev === null || ev === '' || !Number.isInteger(Number(ev)) || ev < 0 || ev > reg.externalMax)) errors.push(`${roll}: external must be a whole number 0–${reg.externalMax} (or mark absent)`);
    });
    if (errors.length) throw bad(`${errors.length} row(s) failed validation. Nothing was saved.`, { errors });
    for (const row of rows) {
      let m = d.marks.find((x) => x.examId === ex.id && x.subjectId === subjectId && x.studentId === row.studentId);
      if (!m) { m = { id: uid('mrk'), examId: ex.id, subjectId, studentId: row.studentId }; d.marks.push(m); }
      Object.assign(m, { internal: Number(row.internal), external: row.absent ? 0 : Number(row.external), absent: !!row.absent, enteredBy: ctx.user.username, enteredAt: new Date().toISOString() });
    }
    ex.subjectStatus = { ...(ex.subjectStatus || {}), [subjectId]: 'entered' };
    audit(ctx, `Saved marks ${d.subjects.find((s) => s.id === subjectId)?.code} (${rows.length} students)`);
    return { saved: rows.length, status: 'entered' };
  });

  r.get('/api/exams/:id/validation', allow(EXAM_ADMIN.concat('hod')), (ctx) => validationReport(ctx.d, getExam(ctx)));

  r.post('/api/exams/:id/verify', allow('examcell', 'admin'), (ctx) => {
    const { d } = ctx;
    const ex = getExam(ctx);
    const rep = validationReport(d, ex).find((x) => x.subjectId === ctx.body.subjectId);
    if (!rep) throw notFound('Subject not in this exam');
    if (rep.missing) throw bad(`${rep.missing} student(s) have no marks — cannot verify`);
    if (rep.outOfRange) throw bad('Some marks are out of range');
    if (rep.anomalies && !ctx.body.acknowledgeAnomalies) throw new HttpError(409, `${rep.anomalies} high-internal / low-external case(s) need moderation review. Confirm to verify anyway.`, { anomalies: rep.anomalies });
    ex.subjectStatus = { ...(ex.subjectStatus || {}), [ctx.body.subjectId]: 'verified' };
    audit(ctx, `Verified marks ${rep.code}`);
    return rep;
  });

  r.post('/api/exams/:id/publish', allow('examcell', 'admin'), (ctx) => {
    const { d } = ctx;
    const ex = getExam(ctx);
    if (ex.status === 'published') throw bad('Already published');
    const rep = validationReport(d, ex);
    const pending = rep.filter((x) => x.status !== 'verified');
    if (pending.length) throw bad(`Cannot publish: ${pending.length} subject(s) not verified (${pending.slice(0, 4).map((x) => x.code).join(', ')}${pending.length > 4 ? '…' : ''})`, { pending });
    ex.status = 'published';
    ex.publishedAt = new Date().toISOString();
    d.notices.unshift({ id: uid('ntc'), title: `Results published: ${ex.name}`, body: 'Results and grade cards are available under Results.', audience: ['student', 'parent', 'hod', 'faculty'], createdBy: 'Controller of Examinations', createdAt: today() });
    audit(ctx, `Published results ${ex.name}`);
    return ex;
  });

  // ---------- Supplementary ----------
  r.post('/api/exams/:id/supplementary', allow(EXAM_ADMIN), (ctx) => {
    const { d } = ctx;
    const ex = getExam(ctx);
    if (ex.status !== 'published' || ex.type !== 'regular') throw bad('Supplementary exams are created from a published regular exam');
    if (d.exams.some((e) => e.parentExamId === ex.id)) throw bad('Supplementary exam already created for this exam');
    const failedSubs = [...new Set(d.marks.filter((m) => m.examId === ex.id).filter((m) => { const st = d.students.find((s) => s.id === m.studentId); return !gradeFor(regulationFor(d, st), m.internal, m.external, m.absent).pass; }).map((m) => m.subjectId))];
    if (!failedSubs.length) throw bad('No failures in this exam — no supplementary needed');
    const start = new Date(Date.now() + 21 * 86400000);
    const supp = { id: uid('exm'), name: `Supplementary Examinations — ${ex.name.split('—')[1]?.trim() || ''}`.trim(), type: 'supplementary', parentExamId: ex.id, academicYear: d.tenant.academicYear, sectionIds: [], subjectIds: failedSubs, status: 'scheduled', feePerSubject: 500, subjectStatus: {}, schedule: failedSubs.map((s, i) => ({ subjectId: s, date: new Date(start.getTime() + (i % 5) * 86400000).toISOString().slice(0, 10), session: i >= 5 ? 'AN' : 'FN' })) };
    d.exams.push(supp);
    audit(ctx, `Created ${supp.name}`);
    return supp;
  });
  r.post('/api/exams/:id/register', (ctx) => {
    const { d, user } = ctx;
    const ex = getExam(ctx);
    if (ex.type !== 'supplementary') throw bad('Registration is only needed for supplementary exams; regular registration is automatic');
    if (ex.status !== 'scheduled') throw bad('Registration closed');
    const studentId = user.role === 'student' ? user.studentId : ctx.body.studentId;
    if (!['student', ...EXAM_ADMIN].includes(user.role)) throw forbidden();
    const st = getStudent(ctx, studentId);
    const backlogIds = resultsFor(d, st.id).backlogs.map((b) => b.subjectId);
    const subjectIds = (ctx.body.subjectIds || backlogIds).filter((s) => ex.subjectIds.includes(s));
    const invalid = subjectIds.filter((s) => !backlogIds.includes(s));
    if (invalid.length) throw bad('You can only register for subjects you have not passed');
    if (!subjectIds.length) throw bad('No backlog subjects to register');
    if (d.suppRegistrations.some((r) => r.examId === ex.id && r.studentId === st.id)) throw bad('Already registered');
    const fee = subjectIds.length * ex.feePerSubject;
    const inv = { id: uid('inv'), studentId: st.id, examId: ex.id, title: `Supplementary Exam Fee (${subjectIds.length} subject${subjectIds.length > 1 ? 's' : ''})`, items: [{ name: 'Supplementary fee', amount: fee }], amount: fee, paid: 0, dueDate: ex.schedule[0].date, createdAt: today() };
    d.invoices.push(inv);
    const reg = { id: uid('srg'), examId: ex.id, studentId: st.id, subjectIds, fee, invoiceId: inv.id, paid: false, at: new Date().toISOString() };
    d.suppRegistrations.push(reg);
    audit(ctx, `Registered ${st.rollNo} for supplementary (${subjectIds.length})`);
    return reg;
  });

  // ---------- Results ----------
  r.get('/api/results/student/:id', (ctx) => {
    const { d } = ctx;
    const st = getStudent(ctx, ctx.params.id);
    return { student: { id: st.id, rollNo: st.rollNo, name: st.name, programme: d.programmes.find((p) => p.id === st.programmeId)?.name, section: sectionLabel(d, st.sectionId) }, institution: d.tenant.name, ...resultsFor(d, st.id) };
  });
  r.get('/api/results/exam/:id', (ctx) => {
    const { d } = ctx;
    const ex = getExam(ctx);
    if (ex.status !== 'published') throw bad('Results not published yet');
    const visible = new Set(visibleStudents(ctx).map((s) => s.id));
    const studs = examStudents(d, ex).filter((s) => visible.has(s.id));
    const rows = studs.map((s) => {
      const res = resultsFor(d, s.id).exams.find((e) => e.examId === ex.id);
      return res && { id: s.id, rollNo: s.rollNo, name: s.name, section: sectionLabel(d, s.sectionId), sgpa: res.sgpa, passed: res.passed, failed: res.subjects.filter((x) => !x.pass).map((x) => x.code) };
    }).filter(Boolean);
    const bySubject = ex.subjectIds.map((sid) => {
      const ms = d.marks.filter((m) => m.examId === ex.id && m.subjectId === sid && visible.has(m.studentId));
      if (!ms.length) return null;
      const pass = ms.filter((m) => gradeFor(regulationFor(d, d.students.find((s) => s.id === m.studentId)), m.internal, m.external, m.absent).pass).length;
      const sub = d.subjects.find((s) => s.id === sid);
      return { code: sub.code, name: sub.name, appeared: ms.length, passed: pass, passPct: Math.round((pass / ms.length) * 100) };
    }).filter(Boolean);
    return { exam: ex.name, students: rows.sort((a, b) => b.sgpa - a.sgpa), bySubject, passPct: rows.length ? Math.round((rows.filter((x) => x.passed).length / rows.length) * 100) : 0 };
  });
}

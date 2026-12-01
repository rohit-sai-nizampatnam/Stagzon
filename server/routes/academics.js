// Modules 2–4: Academic management, Timetable, Attendance (period-wise, QR, missed)
// plus course content & assignments.
import crypto from 'node:crypto';
import { allow } from '../lib/auth.js';
import { bad, notFound, forbidden } from '../lib/router.js';
import { uid } from '../lib/db.js';
import { attendanceStatus, attendanceFor } from '../lib/academics.js';
import { audit, today, visibleSubjects, visibleStudents, facultySectionIds, require, sectionLabel, getStudent, persist } from './_helpers.js';
import { missedAttendance } from './core.js';

const ADMIN_LIKE = ['admin', 'principal'];

function canMark(ctx, sectionId, subjectId) {
  const { d, user } = ctx;
  const sub = d.subjects.find((s) => s.id === subjectId);
  if (!sub || sub.sectionId !== sectionId) throw bad('Subject does not belong to this section');
  if (ADMIN_LIKE.includes(user.role)) return sub;
  if (user.role === 'hod' && d.sections.find((s) => s.id === sectionId)?.deptId === user.deptId) return sub;
  if (user.role === 'faculty' && sub.facultyId === user.facultyId) return sub;
  throw forbidden('Only the subject faculty, HOD or admin can mark this attendance');
}

function checkDate(date) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date || '')) throw bad('Date must be YYYY-MM-DD');
  if (date > today()) throw bad('Cannot mark attendance for a future date');
  const ageDays = (Date.parse(today()) - Date.parse(date)) / 86400000;
  if (ageDays > 30) throw bad('Attendance older than 30 days is locked. Contact the exam cell.');
  if (new Date(date + 'T00:00:00').getDay() === 0) throw bad('Sunday is a holiday');
}

export default function academics(r) {
  // ---------- Academic management ----------
  r.get('/api/academics/calendar', (ctx) => ctx.d.academicCalendar.slice().sort((a, b) => a.date.localeCompare(b.date)));
  r.post('/api/academics/calendar', allow(ADMIN_LIKE), (ctx) => {
    require(ctx.body, ['title', 'date', 'type']);
    const ev = { id: uid('cal'), title: ctx.body.title, date: ctx.body.date, endDate: ctx.body.endDate, type: ctx.body.type };
    ctx.d.academicCalendar.push(ev);
    audit(ctx, `Calendar event ${ev.title}`);
    return ev;
  });
  r.get('/api/academics/curriculum', (ctx) => visibleSubjects(ctx).map((s) => ({ id: s.id, code: s.code, name: s.name, credits: s.credits, section: sectionLabel(ctx.d, s.sectionId), faculty: ctx.d.faculty.find((f) => f.id === s.facultyId)?.name, syllabus: s.syllabus || [], coverage: s.syllabus ? Math.round((s.syllabus.filter((u) => u.covered).length / s.syllabus.length) * 100) : 0 })));
  r.put('/api/academics/curriculum/:subjectId/:unit', (ctx) => {
    const sub = ctx.d.subjects.find((s) => s.id === ctx.params.subjectId);
    if (!sub) throw notFound('Subject not found');
    canMark(ctx, sub.sectionId, sub.id);
    const u = sub.syllabus?.find((x) => x.unit === Number(ctx.params.unit));
    if (!u) throw notFound('Unit not found');
    u.covered = !!ctx.body.covered;
    audit(ctx, `Syllabus ${sub.code} unit ${u.unit} ${u.covered ? 'covered' : 'reopened'}`);
    return sub.syllabus;
  });

  // ---------- Timetable ----------
  r.get('/api/timetable', (ctx) => {
    const { d, user } = ctx;
    let slots = d.timetable;
    let sectionId = ctx.query.sectionId;
    if (['student', 'parent'].includes(user.role)) sectionId = d.students.find((s) => s.id === user.studentId).sectionId;
    if (sectionId) slots = slots.filter((t) => t.sectionId === sectionId);
    else if (user.role === 'faculty' || ctx.query.mine) slots = slots.filter((t) => t.facultyId === (ctx.query.facultyId || user.facultyId));
    else if (ctx.query.facultyId) slots = slots.filter((t) => t.facultyId === ctx.query.facultyId);
    else slots = slots.filter((t) => t.sectionId === d.sections[0].id);
    return slots.map((t) => ({ ...t, subject: d.subjects.find((s) => s.id === t.subjectId)?.name || t.note || 'Free', subjectCode: d.subjects.find((s) => s.id === t.subjectId)?.code, faculty: d.faculty.find((f) => f.id === t.facultyId)?.name, section: sectionLabel(d, t.sectionId) }));
  });
  r.put('/api/timetable', allow(ADMIN_LIKE.concat('hod')), (ctx) => {
    const { d } = ctx;
    const { sectionId, day, period, subjectId } = ctx.body;
    if (!(day >= 1 && day <= 6 && period >= 1 && period <= 6)) throw bad('Day must be 1–6 and period 1–6');
    const slot = d.timetable.find((t) => t.sectionId === sectionId && t.day === day && t.period === period);
    if (!slot) throw notFound('Slot not found');
    if (ctx.user.role === 'hod' && d.sections.find((s) => s.id === sectionId)?.deptId !== ctx.user.deptId) throw forbidden();
    if (!subjectId) { Object.assign(slot, { subjectId: null, facultyId: null, note: ctx.body.note || 'Library / Sports' }); }
    else {
      const sub = d.subjects.find((s) => s.id === subjectId && s.sectionId === sectionId && s.current);
      if (!sub) throw bad('Subject not taught in this section');
      const clash = d.timetable.find((t) => t !== slot && t.facultyId === sub.facultyId && t.day === day && t.period === period);
      if (clash) throw bad(`Clash: ${d.faculty.find((f) => f.id === sub.facultyId)?.name} already teaches ${sectionLabel(d, clash.sectionId)} in this period`);
      Object.assign(slot, { subjectId, facultyId: sub.facultyId, note: undefined });
    }
    audit(ctx, `Timetable updated (${sectionLabel(d, sectionId)} D${day} P${period})`);
    return slot;
  });

  // ---------- Attendance ----------
  r.get('/api/attendance/my-classes', (ctx) => {
    const { d, user } = ctx;
    const date = ctx.query.date || today();
    const dow = new Date(date + 'T00:00:00').getDay();
    let slots = d.timetable.filter((t) => t.day === dow && t.subjectId);
    if (user.role === 'faculty') slots = slots.filter((t) => t.facultyId === user.facultyId);
    else if (user.role === 'hod') slots = slots.filter((t) => d.sections.find((s) => s.id === t.sectionId)?.deptId === user.deptId);
    else if (!ADMIN_LIKE.includes(user.role)) throw forbidden();
    return slots.sort((a, b) => a.period - b.period).map((t) => ({ ...t, date, subject: d.subjects.find((s) => s.id === t.subjectId)?.name, section: sectionLabel(d, t.sectionId), marked: d.attendance.some((a) => a.date === date && a.period === t.period && a.sectionId === t.sectionId) }));
  });

  r.get('/api/attendance/sheet', (ctx) => {
    const { d } = ctx;
    const { sectionId, subjectId, date, period } = ctx.query;
    canMark(ctx, sectionId, subjectId);
    const students = d.students.filter((s) => s.sectionId === sectionId && s.status === 'active').sort((a, b) => a.rollNo.localeCompare(b.rollNo));
    const existing = d.attendance.find((a) => a.date === date && a.period === Number(period) && a.sectionId === sectionId);
    const qr = d.qrSessions.find((q) => q.sectionId === sectionId && q.date === date && q.period === Number(period));
    return {
      existing: !!existing, markedAt: existing?.markedAt,
      students: students.map((s) => ({ id: s.id, rollNo: s.rollNo, name: s.name, present: existing ? !existing.absentees.includes(s.id) : qr ? qr.present.includes(s.id) : true, overall: attendanceFor(d, s.id).pct })),
      qr: qr && { code: qr.code, expiresAt: qr.expiresAt, present: qr.present.length },
    };
  });

  // Upsert so re-submitting the same period corrects instead of duplicating
  r.post('/api/attendance', (ctx) => {
    const { d } = ctx;
    require(ctx.body, ['sectionId', 'subjectId', 'date', 'period', 'absentees']);
    const { sectionId, subjectId, date } = ctx.body;
    const period = Number(ctx.body.period);
    canMark(ctx, sectionId, subjectId);
    checkDate(date);
    if (!(period >= 1 && period <= 6)) throw bad('Period must be 1–6');
    const roster = d.students.filter((s) => s.sectionId === sectionId && s.status === 'active').map((s) => s.id);
    const absentees = [...new Set(ctx.body.absentees)].filter((x) => roster.includes(x));
    if (absentees.length !== new Set(ctx.body.absentees).size) throw bad('Absentee list contains students outside this section');
    let rec = d.attendance.find((a) => a.date === date && a.period === period && a.sectionId === sectionId);
    const updating = !!rec;
    if (!rec) { rec = { id: uid('att'), date, period, sectionId }; d.attendance.push(rec); }
    Object.assign(rec, { subjectId, facultyId: d.subjects.find((s) => s.id === subjectId).facultyId, absentees, total: roster.length, markedBy: ctx.user.username, markedAt: new Date().toISOString(), mode: ctx.body.mode || 'manual' });
    d.qrSessions = d.qrSessions.filter((q) => !(q.sectionId === sectionId && q.date === date && q.period === period));
    audit(ctx, `${updating ? 'Corrected' : 'Marked'} attendance ${sectionLabel(d, sectionId)} ${date} P${period}: ${roster.length - absentees.length}/${roster.length} present`);
    return { ...rec, updated: updating, present: roster.length - absentees.length };
  });

  // QR attendance: faculty opens a short-lived code, students check in, faculty finalises
  r.post('/api/attendance/qr', (ctx) => {
    const { d } = ctx;
    const { sectionId, subjectId, period } = ctx.body;
    canMark(ctx, sectionId, subjectId);
    const date = today();
    d.qrSessions = d.qrSessions.filter((q) => q.expiresAt > Date.now() - 3600000 && !(q.sectionId === sectionId && q.date === date && q.period === Number(period)));
    const q = { id: uid('qr'), sectionId, subjectId, period: Number(period), date, code: crypto.randomBytes(3).toString('hex').toUpperCase(), expiresAt: Date.now() + 5 * 60 * 1000, present: [], createdBy: ctx.user.username };
    d.qrSessions.push(q);
    persist(ctx);
    return q;
  });
  r.post('/api/attendance/qr/checkin', allow('student'), (ctx) => {
    const { d, user } = ctx;
    require(ctx.body, ['code']);
    const st = d.students.find((s) => s.id === user.studentId);
    const q = d.qrSessions.find((x) => x.code === String(ctx.body.code).trim().toUpperCase());
    if (!q) throw bad('Invalid QR code');
    if (q.expiresAt < Date.now()) throw bad('QR code expired — ask your faculty to refresh it');
    if (q.sectionId !== st.sectionId) throw forbidden('This QR code is for another section');
    if (q.present.includes(st.id)) return { message: 'Already checked in', subject: d.subjects.find((s) => s.id === q.subjectId)?.name };
    q.present.push(st.id);
    persist(ctx);
    return { message: 'Checked in successfully', subject: d.subjects.find((s) => s.id === q.subjectId)?.name, period: q.period };
  });

  r.get('/api/attendance/missed', (ctx) => missedAttendance(ctx, Number(ctx.query.days) || 7));

  r.get('/api/attendance/summary', (ctx) => {
    const { d } = ctx;
    let list = visibleStudents(ctx);
    if (ctx.query.sectionId) list = list.filter((s) => s.sectionId === ctx.query.sectionId);
    return list.map((s) => ({ id: s.id, rollNo: s.rollNo, name: s.name, section: sectionLabel(d, s.sectionId), ...attendanceStatus(d, s) })).sort((a, b) => a.pct - b.pct);
  });

  r.get('/api/attendance/student/:id', (ctx) => {
    const st = getStudent(ctx, ctx.params.id);
    const recs = ctx.d.attendance.filter((a) => a.sectionId === st.sectionId).sort((a, b) => b.date.localeCompare(a.date) || a.period - b.period).slice(0, 120);
    return recs.map((a) => ({ date: a.date, period: a.period, subject: ctx.d.subjects.find((s) => s.id === a.subjectId)?.name, present: !a.absentees.includes(st.id) }));
  });

  // ---------- Course content & assignments ----------
  r.get('/api/lms/subjects', (ctx) => visibleSubjects(ctx).map((s) => ({ id: s.id, code: s.code, name: s.name, section: sectionLabel(ctx.d, s.sectionId), faculty: ctx.d.faculty.find((f) => f.id === s.facultyId)?.name, contents: ctx.d.content.filter((c) => c.subjectId === s.id).length, assignments: ctx.d.assignments.filter((a) => a.subjectId === s.id).length })));
  r.get('/api/lms/subjects/:id', (ctx) => {
    const { d, user } = ctx;
    const sub = visibleSubjects(ctx).find((s) => s.id === ctx.params.id);
    if (!sub) throw notFound('Subject not found');
    const students = d.students.filter((s) => s.sectionId === sub.sectionId && s.status === 'active');
    return {
      ...sub, section: sectionLabel(d, sub.sectionId),
      content: d.content.filter((c) => c.subjectId === sub.id),
      assignments: d.assignments.filter((a) => a.subjectId === sub.id).map((a) => {
        const subs = d.submissions.filter((x) => x.assignmentId === a.id);
        const mine = ['student', 'parent'].includes(user.role) ? subs.find((x) => x.studentId === user.studentId) : undefined;
        return { ...a, submitted: subs.length, total: students.length, mine, submissions: ['student', 'parent'].includes(user.role) ? undefined : subs.map((x) => ({ ...x, rollNo: d.students.find((s) => s.id === x.studentId)?.rollNo, name: d.students.find((s) => s.id === x.studentId)?.name })) };
      }),
    };
  });
  r.post('/api/lms/content', (ctx) => {
    require(ctx.body, ['subjectId', 'title', 'type']);
    const sub = ctx.d.subjects.find((s) => s.id === ctx.body.subjectId);
    if (!sub) throw notFound('Subject not found');
    canMark(ctx, sub.sectionId, sub.id);
    if (ctx.body.url && !/^https?:\/\//.test(ctx.body.url)) throw bad('Link must start with http:// or https://');
    const c = { id: uid('cnt'), subjectId: sub.id, title: ctx.body.title, type: ctx.body.type, url: ctx.body.url || '', body: ctx.body.body || '', createdAt: today(), facultyId: sub.facultyId };
    ctx.d.content.push(c);
    audit(ctx, `Uploaded content "${c.title}"`);
    return c;
  });
  r.post('/api/lms/assignments', (ctx) => {
    require(ctx.body, ['subjectId', 'title', 'dueDate', 'maxMarks']);
    const sub = ctx.d.subjects.find((s) => s.id === ctx.body.subjectId);
    if (!sub) throw notFound('Subject not found');
    canMark(ctx, sub.sectionId, sub.id);
    if (ctx.body.dueDate < today()) throw bad('Due date cannot be in the past');
    const a = { id: uid('asg'), subjectId: sub.id, title: ctx.body.title, description: ctx.body.description || '', dueDate: ctx.body.dueDate, maxMarks: Number(ctx.body.maxMarks), createdAt: today(), facultyId: sub.facultyId };
    ctx.d.assignments.push(a);
    audit(ctx, `Created assignment "${a.title}"`);
    return a;
  });
  r.post('/api/lms/assignments/:id/submit', allow('student'), (ctx) => {
    const { d, user } = ctx;
    const a = d.assignments.find((x) => x.id === ctx.params.id);
    if (!a) throw notFound('Assignment not found');
    const st = d.students.find((s) => s.id === user.studentId);
    if (d.subjects.find((s) => s.id === a.subjectId)?.sectionId !== st.sectionId) throw forbidden();
    if (!ctx.body.text && !ctx.body.fileName) throw bad('Write an answer or attach a file');
    if (ctx.body.fileSize && ctx.body.fileSize > 2 * 1024 * 1024) throw bad('File must be under 2 MB');
    let s = d.submissions.find((x) => x.assignmentId === a.id && x.studentId === st.id);
    if (s && s.marks !== null && s.marks !== undefined) throw bad('Already graded — resubmission closed');
    const late = today() > a.dueDate;
    if (!s) { s = { id: uid('smb'), assignmentId: a.id, studentId: st.id, marks: null }; d.submissions.push(s); }
    Object.assign(s, { text: String(ctx.body.text || '').slice(0, 5000), fileName: ctx.body.fileName || '', submittedAt: new Date().toISOString(), late });
    audit(ctx, `Submitted "${a.title}"${late ? ' (late)' : ''}`);
    return s;
  });
  r.put('/api/lms/submissions/:id', (ctx) => {
    const s = ctx.d.submissions.find((x) => x.id === ctx.params.id);
    if (!s) throw notFound();
    const a = ctx.d.assignments.find((x) => x.id === s.assignmentId);
    const sub = ctx.d.subjects.find((x) => x.id === a.subjectId);
    canMark(ctx, sub.sectionId, sub.id);
    const m = Number(ctx.body.marks);
    if (!Number.isFinite(m) || m < 0 || m > a.maxMarks) throw bad(`Marks must be between 0 and ${a.maxMarks}`);
    s.marks = m;
    s.feedback = ctx.body.feedback || '';
    audit(ctx, `Graded submission for "${a.title}"`);
    return s;
  });
}

export { facultySectionIds };

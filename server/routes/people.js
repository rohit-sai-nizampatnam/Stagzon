// Module 1: Student Management (admissions, profiles, documents, sections)
// plus faculty records and faculty attendance.
import { allow, hashPassword } from '../lib/auth.js';
import { bad, notFound, forbidden } from '../lib/router.js';
import { uid } from '../lib/db.js';
import { DEFAULT_PASSWORD as DEMO_PASSWORD } from '../lib/seed.js';
import { attendanceStatus, subjectWiseAttendance, resultsFor, feeStatus } from '../lib/academics.js';
import { audit, getStudent, visibleStudents, require, sectionLabel, today } from './_helpers.js';

const ADMIN_LIKE = ['admin', 'principal'];
const ROLL_RE = /^[A-Z0-9-]{4,20}$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_RE = /^[6-9]\d{9}$/;

function validateStudent(d, b, existingId) {
  const errors = [];
  if (!b.name || String(b.name).trim().length < 3) errors.push('Name must be at least 3 characters');
  if (!ROLL_RE.test(String(b.rollNo || '').toUpperCase())) errors.push('Roll number must be 4–20 letters/digits');
  if (d.students.some((s) => s.rollNo.toUpperCase() === String(b.rollNo).toUpperCase() && s.id !== existingId && s.status !== 'deleted')) errors.push(`Roll number ${b.rollNo} already exists`);
  if (!d.sections.some((s) => s.id === b.sectionId)) errors.push('Section is invalid');
  if (b.email && !EMAIL_RE.test(b.email)) errors.push('Email is invalid');
  if (b.phone && !PHONE_RE.test(String(b.phone))) errors.push('Mobile must be a 10-digit Indian number');
  if (b.parentPhone && !PHONE_RE.test(String(b.parentPhone))) errors.push('Parent mobile must be a 10-digit Indian number');
  if (b.gender && !['M', 'F', 'O'].includes(b.gender)) errors.push('Gender must be M, F or O');
  return errors;
}

function createStudent(ctx, b) {
  const { d } = ctx;
  const sec = d.sections.find((s) => s.id === b.sectionId);
  const prog = d.programmes.find((p) => p.id === sec.programmeId);
  const st = {
    id: uid('stu'), rollNo: String(b.rollNo).toUpperCase(), name: String(b.name).trim(), gender: b.gender || 'O', dob: b.dob || '',
    sectionId: sec.id, programmeId: sec.programmeId, deptId: sec.deptId, year: sec.year, sem: sec.sem,
    email: b.email || '', phone: b.phone || '', parentName: b.parentName || '', parentPhone: b.parentPhone || '', address: b.address || '',
    admissionYear: Number(b.admissionYear) || new Date().getFullYear(), category: b.category || 'OC', status: 'active', hostelRoomId: null, transport: null,
    documents: [{ name: 'SSC Memo', status: 'pending' }, { name: 'Intermediate Memo', status: 'pending' }, { name: 'Transfer Certificate', status: 'pending' }, { name: 'Aadhaar Copy', status: 'pending' }],
  };
  d.students.push(st);
  const { salt, hash } = hashPassword(DEMO_PASSWORD);
  d.users.push({ id: uid('u'), username: st.rollNo, name: st.name, role: 'student', studentId: st.id, salt, hash, active: true, mustChangePassword: true });
  d.users.push({ id: uid('u'), username: `p.${st.rollNo}`, name: `${st.parentName || 'Parent'} (Parent of ${st.name})`, role: 'parent', studentId: st.id, salt, hash, active: true, mustChangePassword: true });
  if (prog?.annualFee) {
    const items = [{ name: 'Tuition Fee', amount: prog.annualFee }];
    if (prog.misc && (prog.miscRule === 'yearly' || st.year === 1)) items.push({ name: 'Miscellaneous Fee', amount: prog.misc });
    d.invoices.push({ id: uid('inv'), studentId: st.id, title: `Programme Fee ${d.tenant.academicYear} — Year ${st.year}`, items, amount: items.reduce((a, i) => a + i.amount, 0), paid: 0, dueDate: today(), createdAt: today() });
  }
  return st;
}

export default function people(r) {
  r.get('/api/students', (ctx) => {
    const { d } = ctx;
    const q = (ctx.query.q || '').toLowerCase();
    let list = visibleStudents(ctx);
    if (ctx.query.sectionId) list = list.filter((s) => s.sectionId === ctx.query.sectionId);
    if (ctx.query.deptId) list = list.filter((s) => s.deptId === ctx.query.deptId);
    if (q) list = list.filter((s) => s.name.toLowerCase().includes(q) || s.rollNo.toLowerCase().includes(q) || s.phone.includes(q));
    return list.map((s) => {
      const a = attendanceStatus(d, s);
      return { id: s.id, rollNo: s.rollNo, name: s.name, gender: s.gender, section: sectionLabel(d, s.sectionId), sectionId: s.sectionId, year: s.year, sem: s.sem, phone: s.phone, attendance: a.pct, attendanceStatus: a.status, hostel: !!s.hostelRoomId, transport: !!s.transport, feeDue: feeStatus(d, s.id).due };
    });
  });

  r.get('/api/students/:id', (ctx) => {
    const { d } = ctx;
    const st = getStudent(ctx, ctx.params.id);
    const room = d.rooms.find((x) => x.id === st.hostelRoomId);
    const route = st.transport && d.routes.find((x) => x.id === st.transport.routeId);
    return {
      ...st,
      section: sectionLabel(d, st.sectionId),
      programme: d.programmes.find((p) => p.id === st.programmeId)?.name,
      department: d.departments.find((p) => p.id === st.deptId)?.name,
      attendance: attendanceStatus(d, st),
      subjectAttendance: subjectWiseAttendance(d, st),
      results: resultsFor(d, st.id),
      fees: feeStatus(d, st.id),
      invoices: d.invoices.filter((i) => i.studentId === st.id),
      hostel: room && { room: room.number, block: d.hostelBlocks.find((b) => b.id === room.blockId)?.name, type: room.type },
      transportInfo: route && { ...st.transport, route: route.name, busNo: route.busNo, stop: route.stops.find((s) => s.id === st.transport.stopId)?.name },
      applications: d.applications.filter((a) => a.studentId === st.id).map((a) => ({ ...a, company: d.placementDrives.find((p) => p.id === a.driveId)?.company })),
    };
  });

  r.post('/api/students', allow(ADMIN_LIKE), (ctx) => {
    const errors = validateStudent(ctx.d, ctx.body);
    if (errors.length) throw bad(errors.join('; '), { errors });
    const st = createStudent(ctx, ctx.body);
    audit(ctx, `Added student ${st.rollNo}`);
    return st;
  });

  r.put('/api/students/:id', allow(ADMIN_LIKE), (ctx) => {
    const st = getStudent(ctx, ctx.params.id);
    const merged = { ...st, ...ctx.body };
    const errors = validateStudent(ctx.d, merged, st.id);
    if (errors.length) throw bad(errors.join('; '), { errors });
    for (const k of ['name', 'gender', 'dob', 'email', 'phone', 'parentName', 'parentPhone', 'address', 'category', 'status']) if (ctx.body[k] !== undefined) st[k] = ctx.body[k];
    if (ctx.body.sectionId && ctx.body.sectionId !== st.sectionId) {
      const sec = ctx.d.sections.find((s) => s.id === ctx.body.sectionId);
      Object.assign(st, { sectionId: sec.id, programmeId: sec.programmeId, deptId: sec.deptId, year: sec.year, sem: sec.sem });
    }
    audit(ctx, `Updated student ${st.rollNo}`);
    return st;
  });

  r.delete('/api/students/:id', allow('admin'), (ctx) => {
    const st = getStudent(ctx, ctx.params.id);
    st.status = 'deleted'; // soft delete keeps exam & fee history
    ctx.d.users.filter((u) => u.studentId === st.id).forEach((u) => { u.active = false; });
    audit(ctx, `Archived student ${st.rollNo}`);
    return { ok: true };
  });

  // CSV import with row-level validation report (partial import never corrupts data)
  r.post('/api/students/import', allow(ADMIN_LIKE), (ctx) => {
    const { csv, sectionId, dryRun } = ctx.body;
    if (!csv || typeof csv !== 'string') throw bad('Paste CSV text with a header row');
    if (!ctx.d.sections.some((s) => s.id === sectionId)) throw bad('Choose a valid section');
    const lines = csv.trim().split(/\r?\n/).filter(Boolean);
    if (lines.length < 2) throw bad('CSV needs a header row and at least one student');
    if (lines.length > 501) throw bad('Import at most 500 students at a time');
    const header = lines[0].split(',').map((h) => h.trim().toLowerCase());
    const col = (n) => header.indexOf(n);
    if (col('rollno') < 0 || col('name') < 0) throw bad('Header must include rollNo and name');
    const results = [];
    const seen = new Set();
    for (let i = 1; i < lines.length; i++) {
      const cells = lines[i].split(',').map((c) => c.trim());
      const row = Object.fromEntries(header.map((h, k) => [h, cells[k] || '']));
      const b = { rollNo: row.rollno, name: row.name, gender: (row.gender || 'O').toUpperCase().slice(0, 1), phone: row.phone, email: row.email, parentName: row.parentname, parentPhone: row.parentphone, dob: row.dob, sectionId };
      const errors = validateStudent(ctx.d, b);
      if (seen.has(String(b.rollNo).toUpperCase())) errors.push('Duplicate roll number inside this file');
      seen.add(String(b.rollNo).toUpperCase());
      results.push({ line: i + 1, rollNo: b.rollNo, name: b.name, ok: !errors.length, errors });
      if (!errors.length && !dryRun) createStudent(ctx, b);
    }
    const imported = dryRun ? 0 : results.filter((x) => x.ok).length;
    if (imported) audit(ctx, `Imported ${imported} students`);
    return { imported, failed: results.filter((x) => !x.ok).length, dryRun: !!dryRun, results };
  });

  // Documents & certificates
  r.post('/api/students/:id/certificates', (ctx) => {
    const st = getStudent(ctx, ctx.params.id);
    const type = ctx.body.type || 'Bonafide Certificate';
    if (!['Bonafide Certificate', 'Study Certificate', 'Transfer Certificate', 'Conduct Certificate'].includes(type)) throw bad('Unknown certificate type');
    const doc = st.documents.find((x) => x.name === type);
    if (doc && ['requested', 'issued'].includes(doc.status) && type !== 'Bonafide Certificate') throw bad(`${type} already ${doc.status}`);
    if (doc) doc.status = 'requested'; else st.documents.push({ name: type, status: 'requested', requestedAt: today() });
    audit(ctx, `Requested ${type} for ${st.rollNo}`);
    return st.documents;
  });
  r.put('/api/students/:id/documents', allow(ADMIN_LIKE), (ctx) => {
    const st = getStudent(ctx, ctx.params.id);
    const doc = st.documents.find((x) => x.name === ctx.body.name);
    if (!doc) throw notFound('Document not found');
    if (!['verified', 'pending', 'issued', 'rejected'].includes(ctx.body.status)) throw bad('Invalid status');
    doc.status = ctx.body.status;
    audit(ctx, `${ctx.body.status} ${doc.name} for ${st.rollNo}`);
    return st.documents;
  });

  // ---------- Admissions ----------
  r.get('/api/admissions', allow(ADMIN_LIKE), (ctx) => ctx.d.admissions.map((a) => ({ ...a, programme: ctx.d.programmes.find((p) => p.id === a.programmeId)?.name })));
  r.post('/api/admissions', allow(ADMIN_LIKE), (ctx) => {
    require(ctx.body, ['name', 'programmeId', 'phone']);
    if (!PHONE_RE.test(String(ctx.body.phone))) throw bad('Mobile must be a 10-digit Indian number');
    if (!ctx.d.programmes.some((p) => p.id === ctx.body.programmeId)) throw bad('Programme is invalid');
    const a = { id: uid('adm'), applicationNo: `APP-${ctx.tenant}-${Date.now().toString().slice(-6)}`, status: 'applied', appliedAt: today(), documents: { marksMemo: false, tc: false, photo: false }, ...ctx.body };
    ctx.d.admissions.unshift(a);
    audit(ctx, `New application ${a.applicationNo}`);
    return a;
  });
  r.put('/api/admissions/:id', allow(ADMIN_LIKE), (ctx) => {
    const a = ctx.d.admissions.find((x) => x.id === ctx.params.id);
    if (!a) throw notFound('Application not found');
    const next = ctx.body.status;
    const flow = { applied: ['verified', 'rejected'], verified: ['admitted', 'rejected'], admitted: [], rejected: ['applied'] };
    if (!flow[a.status]?.includes(next)) throw bad(`Cannot move application from ${a.status} to ${next}`);
    if (next === 'verified' && !(a.documents.marksMemo && a.documents.tc)) {
      if (!ctx.body.documents) throw bad('Marks memo and TC must be received before verification');
      Object.assign(a.documents, ctx.body.documents);
      if (!(a.documents.marksMemo && a.documents.tc)) throw bad('Marks memo and TC must be received before verification');
    }
    if (next === 'admitted') {
      require(ctx.body, ['sectionId', 'rollNo']);
      const sec = ctx.d.sections.find((s) => s.id === ctx.body.sectionId);
      if (!sec || sec.programmeId !== a.programmeId) throw bad('Choose a section of the applied programme');
      const b = { rollNo: ctx.body.rollNo, name: a.name, gender: a.gender, phone: a.phone, email: a.email, sectionId: sec.id };
      const errors = validateStudent(ctx.d, b);
      if (errors.length) throw bad(errors.join('; '));
      const st = createStudent(ctx, b);
      a.studentId = st.id;
    }
    a.status = next;
    audit(ctx, `Application ${a.applicationNo} → ${next}`);
    return a;
  });

  // ---------- Faculty ----------
  r.get('/api/faculty', (ctx) => {
    if (['student', 'parent'].includes(ctx.user.role)) throw forbidden();
    const { d } = ctx;
    let list = d.faculty;
    if (ctx.user.role === 'hod') list = list.filter((f) => f.deptId === ctx.user.deptId);
    const month = today().slice(0, 7);
    return list.map((f) => {
      const fa = d.facultyAttendance.filter((x) => x.facultyId === f.id);
      return { ...f, department: d.departments.find((x) => x.id === f.deptId)?.code, subjects: d.subjects.filter((s) => s.facultyId === f.id && s.current).map((s) => `${s.code} ${s.name}`), presentDays: fa.filter((x) => x.status === 'present').length, workingDays: fa.length, todayStatus: fa.find((x) => x.date === today())?.status || 'not-marked', month };
    });
  });
  r.post('/api/faculty', allow(ADMIN_LIKE), (ctx) => {
    require(ctx.body, ['name', 'deptId', 'designation', 'email']);
    if (!EMAIL_RE.test(ctx.body.email)) throw bad('Email is invalid');
    if (!ctx.d.departments.some((x) => x.id === ctx.body.deptId)) throw bad('Department is invalid');
    const f = { id: uid('fac'), empId: `${ctx.tenant}F${Date.now().toString().slice(-5)}`, joined: today(), phone: '', ...ctx.body };
    ctx.d.faculty.push(f);
    const { salt, hash } = hashPassword(DEMO_PASSWORD);
    ctx.d.users.push({ id: uid('u'), username: f.empId.toLowerCase(), name: f.name, role: 'faculty', facultyId: f.id, deptId: f.deptId, salt, hash, active: true, mustChangePassword: true });
    audit(ctx, `Added faculty ${f.name}`);
    return { ...f, username: f.empId.toLowerCase() };
  });

  // Faculty self check-in (Web / QR) and admin marking
  r.post('/api/faculty-attendance', (ctx) => {
    const { d, user } = ctx;
    let facultyId = user.facultyId;
    if (ADMIN_LIKE.includes(user.role) || user.role === 'hod') facultyId = ctx.body.facultyId || facultyId;
    if (!facultyId) throw forbidden('Only faculty can check in');
    if (user.role === 'hod' && d.faculty.find((f) => f.id === facultyId)?.deptId !== user.deptId) throw forbidden();
    const date = today();
    const status = ctx.body.status || 'present';
    if (!['present', 'absent', 'leave', 'on-duty'].includes(status)) throw bad('Invalid status');
    const ist = new Date(Date.now() + 5.5 * 3600 * 1000);
    let rec = d.facultyAttendance.find((x) => x.facultyId === facultyId && x.date === date);
    if (rec && rec.status === 'present' && status === 'present' && facultyId === user.facultyId) return { ...rec, message: 'Already checked in today' };
    if (!rec) { rec = { id: uid('fa'), facultyId, date }; d.facultyAttendance.push(rec); }
    Object.assign(rec, { status, inTime: status === 'present' ? ist.toISOString().slice(11, 16) : null, mode: ctx.body.mode || 'Web' });
    audit(ctx, `Faculty attendance ${status} for ${d.faculty.find((f) => f.id === facultyId)?.name}`);
    return rec;
  });
  r.get('/api/faculty-attendance', (ctx) => {
    if (['student', 'parent'].includes(ctx.user.role)) throw forbidden();
    const { d, user } = ctx;
    let recs = d.facultyAttendance;
    if (user.role === 'faculty') recs = recs.filter((x) => x.facultyId === user.facultyId);
    if (user.role === 'hod') recs = recs.filter((x) => d.faculty.find((f) => f.id === x.facultyId)?.deptId === user.deptId);
    return recs.slice(-400).reverse().map((x) => ({ ...x, name: d.faculty.find((f) => f.id === x.facultyId)?.name }));
  });
}

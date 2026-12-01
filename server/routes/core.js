import crypto from 'node:crypto';
import { db, tenantExists, resetTenant, storageStatus, storageEvents, uid, flush } from '../lib/db.js';
import { TENANT_CATALOG } from '../lib/seed.js';
import { UNIVERSITY, UNITS, PROGRAMMES } from '../lib/mrv-catalog.js';
import { hashPassword, verifyPassword, signToken, allow, rateLimit, clearRateLimit, STAFF } from '../lib/auth.js';
import { HttpError, bad, notFound } from '../lib/router.js';
import { config } from '../lib/config.js';
import { aiStatus, ask } from '../lib/ai.js';
import { attendanceStatus, resultsFor, feeStatus, examEligibility, subjectWiseAttendance } from '../lib/academics.js';
import { audit, persist, today, visibleStudents, visibleSubjects, require, sectionLabel } from './_helpers.js';

const publicUser = (u) => ({ id: u.id, username: u.username, name: u.name, role: u.role, studentId: u.studentId, facultyId: u.facultyId, deptId: u.deptId, mustChangePassword: !!u.mustChangePassword });

export default function core(r) {
  r.get('/api/health', () => ({ ok: true, time: new Date().toISOString(), version: '1.0.0', storage: storageStatus().mode, ai: aiStatus().provider }), { public: true });

  // Public landing-page data (no sign-in): institution profile + live counts
  r.get('/api/public/overview', () => {
    const d = db('MRV');
    const units = UNITS.map((u) => {
      const progs = PROGRAMMES.filter((p) => p.unit === u.code);
      const dep = d?.departments.find((x) => x.code === u.code);
      return { ...u, programmes: progs.length, intake: progs.reduce((a, p) => a + (p.intake || 0) + (p.nri?.intake || 0), 0), levels: [...new Set(progs.map((p) => p.level))], students: dep ? d.students.filter((s) => s.deptId === dep.id && s.status !== 'deleted').length : 0, highlights: progs.filter((p) => !['PhD', 'Fellowship'].includes(p.level)).slice(0, 6).map((p) => p.name) };
    });
    return { university: UNIVERSITY, units, totals: { programmes: PROGRAMMES.length, intake: units.reduce((a, u) => a + u.intake, 0), units: UNITS.length, schools: UNITS.filter((u) => u.type === 'school').length, constituent: UNITS.filter((u) => u.type === 'constituent').length } };
  }, { public: true });

  r.get('/api/public/programmes', (ctx) => {
    const q = (ctx.query.q || '').toLowerCase();
    return PROGRAMMES.filter((p) => (!ctx.query.unit || p.unit === ctx.query.unit) && (!ctx.query.level || p.level === ctx.query.level) && (!q || p.name.toLowerCase().includes(q)))
      .map((p) => ({ ...p, unitName: UNITS.find((u) => u.code === p.unit)?.name, firstYear: p.tuition == null ? null : p.tuition + (p.misc || 0) }));
  }, { public: true });

  r.get('/api/tenants', () => TENANT_CATALOG.map((t) => ({ code: t.code, name: t.name })), { public: true });

  r.post('/api/auth/login', (ctx) => {
    const { tenant, username, password } = ctx.body;
    require(ctx.body, ['tenant', 'username', 'password']);
    const code = String(tenant).trim().toUpperCase();
    const key = `login:${ctx.ip}:${code}:${String(username).toLowerCase()}`;
    rateLimit(key, 8, 5 * 60 * 1000);
    if (!tenantExists(code)) throw new HttpError(404, `Institution code "${code}" not found. Check the code on your ID card.`);
    const d = db(code);
    const u = d.users.find((x) => x.username.toLowerCase() === String(username).trim().toLowerCase());
    if (!u || !u.active || !verifyPassword(password, u.salt, u.hash)) throw new HttpError(401, 'Incorrect username or password');
    clearRateLimit(key);
    u.lastLogin = new Date().toISOString();
    ctx.d = d; ctx.tenant = code; ctx.user = u;
    audit(ctx, 'Signed in');
    return { token: signToken({ sub: u.id, tenant: code, role: u.role }), user: publicUser(u), tenant: d.tenant };
  }, { public: true });

  // Forgot password: OTP flow. In demo mode the OTP is returned (no SMS gateway).
  r.post('/api/auth/forgot', (ctx) => {
    require(ctx.body, ['tenant', 'username']);
    const code = String(ctx.body.tenant).toUpperCase();
    rateLimit(`forgot:${ctx.ip}`, 5, 10 * 60 * 1000);
    if (!tenantExists(code)) throw notFound('Institution code not found');
    const d = db(code);
    const u = d.users.find((x) => x.username.toLowerCase() === String(ctx.body.username).toLowerCase());
    const otp = String(crypto.randomInt(100000, 999999));
    if (u) {
      d.passwordResets = d.passwordResets.filter((p) => p.userId !== u.id);
      d.passwordResets.push({ userId: u.id, otp, expires: Date.now() + 10 * 60 * 1000, attempts: 0 });
      ctx.d = d; ctx.tenant = code; persist(ctx);
    }
    // Same response whether or not the user exists (no account enumeration)
    return { message: 'If the account exists, an OTP has been sent to the registered mobile number.', devOtp: config.demoMode && u ? otp : undefined };
  }, { public: true });

  r.post('/api/auth/reset', (ctx) => {
    require(ctx.body, ['tenant', 'username', 'otp', 'newPassword']);
    const code = String(ctx.body.tenant).toUpperCase();
    if (!tenantExists(code)) throw notFound('Institution code not found');
    const d = db(code);
    const u = d.users.find((x) => x.username.toLowerCase() === String(ctx.body.username).toLowerCase());
    const pr = u && d.passwordResets.find((p) => p.userId === u.id);
    if (!pr || pr.expires < Date.now()) throw bad('OTP expired or not requested. Request a new OTP.');
    pr.attempts += 1;
    if (pr.attempts > 5) { d.passwordResets = d.passwordResets.filter((p) => p !== pr); throw bad('Too many wrong OTP attempts. Request a new OTP.'); }
    if (pr.otp !== String(ctx.body.otp)) throw bad('Incorrect OTP');
    validatePassword(ctx.body.newPassword);
    Object.assign(u, hashPassword(ctx.body.newPassword), { mustChangePassword: false });
    d.passwordResets = d.passwordResets.filter((p) => p !== pr);
    ctx.d = d; ctx.tenant = code; ctx.user = u;
    audit(ctx, 'Password reset via OTP');
    return { message: 'Password updated. Please sign in.' };
  }, { public: true });

  r.get('/api/auth/me', (ctx) => ({ user: publicUser(ctx.user), tenant: ctx.d.tenant }));

  r.post('/api/auth/change-password', (ctx) => {
    require(ctx.body, ['currentPassword', 'newPassword']);
    if (!verifyPassword(ctx.body.currentPassword, ctx.user.salt, ctx.user.hash)) throw bad('Current password is incorrect');
    validatePassword(ctx.body.newPassword);
    Object.assign(ctx.user, hashPassword(ctx.body.newPassword), { mustChangePassword: false });
    audit(ctx, 'Changed password');
    return { message: 'Password changed' };
  });

  // ---------- Role-aware dashboard ----------
  r.get('/api/dashboard', (ctx) => {
    const { d, user } = ctx;
    const notices = d.notices.filter((n) => n.audience.includes('all') || n.audience.includes(user.role)).slice(0, 5);
    if (['student', 'parent'].includes(user.role)) {
      const st = d.students.find((s) => s.id === user.studentId);
      const dow = new Date(today() + 'T00:00:00').getDay();
      const todaySlots = d.timetable.filter((t) => t.sectionId === st.sectionId && t.day === dow).sort((a, b) => a.period - b.period)
        .map((t) => ({ period: t.period, subject: d.subjects.find((s) => s.id === t.subjectId)?.name || t.note }));
      const exam = d.exams.find((e) => e.status === 'scheduled' && e.sectionIds.includes(st.sectionId));
      const pendingAssignments = d.assignments.filter((a) => d.subjects.find((s) => s.id === a.subjectId)?.sectionId === st.sectionId && !d.submissions.some((x) => x.assignmentId === a.id && x.studentId === st.id));
      return {
        kind: 'student',
        student: { ...st, section: sectionLabel(d, st.sectionId) },
        attendance: attendanceStatus(d, st),
        subjectAttendance: subjectWiseAttendance(d, st),
        results: (({ cgpa, backlogs, creditsEarned }) => ({ cgpa, backlogs: backlogs.length, creditsEarned }))(resultsFor(d, st.id)),
        fees: feeStatus(d, st.id),
        today: todaySlots,
        exam: exam && { id: exam.id, name: exam.name, firstDate: exam.schedule.filter((x) => d.subjects.find((s) => s.id === x.subjectId)?.sectionId === st.sectionId).map((x) => x.date).sort()[0], eligibility: examEligibility(d, exam, st) },
        pendingAssignments: pendingAssignments.length,
        notices,
      };
    }
    const studs = visibleStudents(ctx);
    const subs = visibleSubjects(ctx);
    const statuses = studs.map((s) => attendanceStatus(d, s));
    const avgAtt = statuses.length ? Math.round((statuses.reduce((a, s) => a + s.pct, 0) / statuses.length) * 10) / 10 : 0;
    const ids = new Set(studs.map((s) => s.id));
    const inv = d.invoices.filter((i) => ids.has(i.studentId));
    const missed = missedAttendance(ctx).length;
    const todayStr = today();
    const collectedToday = d.payments.filter((p) => p.date === todayStr && ids.has(p.studentId)).reduce((a, p) => a + p.amount, 0);
    return {
      kind: 'staff',
      counts: {
        students: studs.length,
        faculty: user.role === 'hod' ? d.faculty.filter((f) => f.deptId === user.deptId).length : d.faculty.length,
        subjects: subs.length,
        sections: new Set(studs.map((s) => s.sectionId)).size,
      },
      attendance: { average: avgAtt, condonation: statuses.filter((s) => s.status === 'condonation').length, detained: statuses.filter((s) => s.status === 'detained').length, missedEntries: missed },
      fees: { billed: inv.reduce((a, i) => a + i.amount, 0), collected: inv.reduce((a, i) => a + i.paid, 0), collectedToday },
      hostel: { beds: d.rooms.reduce((a, r) => a + r.capacity, 0), occupied: d.rooms.reduce((a, r) => a + r.occupants.length, 0) },
      transport: { routes: d.routes.length, riders: d.students.filter((s) => s.transport).length },
      placements: { openDrives: d.placementDrives.filter((p) => p.status === 'open').length, selected: d.applications.filter((a) => a.status === 'selected').length },
      exams: d.exams.map((e) => ({ id: e.id, name: e.name, status: e.status })),
      atRisk: studs.map((s, i) => ({ id: s.id, rollNo: s.rollNo, name: s.name, section: sectionLabel(d, s.sectionId), ...statuses[i] })).filter((s) => s.status !== 'eligible').sort((a, b) => a.pct - b.pct).slice(0, 8),
      notices,
    };
  });

  // ---------- Institution setup (structure) ----------
  r.get('/api/setup', (ctx) => {
    const { d } = ctx;
    return {
      tenant: d.tenant,
      regulations: d.regulations,
      departments: d.departments.map((x) => ({ ...x, hod: d.faculty.find((f) => f.id === x.hodFacultyId)?.name })),
      programmes: d.programmes,
      sections: d.sections.map((s) => ({ ...s, students: d.students.filter((x) => x.sectionId === s.id && x.status !== 'deleted').length })),
      subjects: d.subjects.map((s) => ({ ...s, faculty: d.faculty.find((f) => f.id === s.facultyId)?.name, section: sectionLabel(d, s.sectionId) })),
    };
  });

  const ENT = { departments: ['code', 'name'], programmes: ['code', 'name', 'deptId'], sections: ['programmeId', 'year', 'sem', 'name'], subjects: ['code', 'name', 'credits', 'sectionId', 'facultyId'], regulations: ['code', 'name'] };
  r.post('/api/setup/:entity', allow('admin'), (ctx) => {
    const fields = ENT[ctx.params.entity];
    if (!fields) throw notFound('Unknown setup entity');
    require(ctx.body, fields);
    const list = ctx.d[ctx.params.entity];
    if (ctx.body.code && list.some((x) => x.code?.toLowerCase() === String(ctx.body.code).toLowerCase() && (ctx.params.entity !== 'subjects' || x.sectionId === ctx.body.sectionId))) throw bad(`Code "${ctx.body.code}" already exists`);
    const item = { id: uid(ctx.params.entity.slice(0, 3)), ...pickFields(ctx.body, fields.concat(['durationYears', 'minAttendance', 'condonationMin', 'regulationId', 'annualFee'])) };
    if (ctx.params.entity === 'sections') {
      const prog = ctx.d.programmes.find((p) => p.id === item.programmeId);
      if (!prog) throw bad('Programme not found');
      Object.assign(item, { deptId: prog.deptId, year: Number(item.year), sem: Number(item.sem), label: `${prog.name} ${['', 'I', 'II', 'III', 'IV'][item.year] || item.year} Yr · Sem ${item.sem} · ${item.name}`, academicYear: ctx.d.tenant.academicYear, currentSubjectIds: [] });
    }
    if (ctx.params.entity === 'subjects') {
      const sec = ctx.d.sections.find((s) => s.id === item.sectionId);
      if (!sec) throw bad('Section not found');
      Object.assign(item, { credits: Number(item.credits), programmeId: sec.programmeId, sem: sec.sem, current: true });
    }
    if (ctx.params.entity === 'programmes') { item.regulationId = item.regulationId || ctx.d.regulations[0].id; item.annualFee = Number(item.annualFee) || 0; }
    if (ctx.params.entity === 'regulations') Object.assign(item, { ...ctx.d.regulations[0], ...item, id: item.id });
    list.push(item);
    audit(ctx, `Created ${ctx.params.entity.slice(0, -1)} ${item.code || item.name}`);
    return item;
  });

  r.put('/api/setup/regulations/:id', allow('admin'), (ctx) => {
    const reg = ctx.d.regulations.find((x) => x.id === ctx.params.id);
    if (!reg) throw notFound();
    const next = { ...reg };
    for (const k of ['minAttendance', 'condonationMin', 'externalPassMin', 'totalPassMin', 'internalMax', 'externalMax']) {
      if (ctx.body[k] !== undefined) {
        const v = Number(ctx.body[k]);
        if (!Number.isFinite(v) || v < 0 || v > 100) throw bad(`${k} must be between 0 and 100`);
        next[k] = v;
      }
    }
    if (next.condonationMin > next.minAttendance) throw bad('Condonation minimum cannot exceed minimum attendance');
    if (next.externalPassMin > next.externalMax) throw bad('External pass mark cannot exceed external maximum');
    Object.assign(reg, next); // validate fully before mutating
    audit(ctx, `Updated regulation ${reg.code}`);
    return reg;
  });

  // ---------- Notices ----------
  r.get('/api/notices', (ctx) => ctx.d.notices.filter((n) => STAFF.includes(ctx.user.role) && ctx.user.role === 'admin' ? true : n.audience.includes('all') || n.audience.includes(ctx.user.role)));
  r.post('/api/notices', allow('admin', 'hod', 'examcell', 'accounts', 'tpo', 'warden'), (ctx) => {
    require(ctx.body, ['title', 'body']);
    const n = { id: uid('ntc'), title: String(ctx.body.title).slice(0, 140), body: String(ctx.body.body).slice(0, 4000), audience: Array.isArray(ctx.body.audience) && ctx.body.audience.length ? ctx.body.audience : ['all'], createdBy: ctx.user.name, createdAt: today(), pinned: !!ctx.body.pinned };
    ctx.d.notices.unshift(n);
    audit(ctx, `Posted notice "${n.title}"`);
    return n;
  });
  r.delete('/api/notices/:id', allow('admin'), (ctx) => {
    const before = ctx.d.notices.length;
    ctx.d.notices = ctx.d.notices.filter((n) => n.id !== ctx.params.id);
    if (before === ctx.d.notices.length) throw notFound();
    audit(ctx, 'Deleted notice');
    return { ok: true };
  });

  // ---------- Admin / system ----------
  r.get('/api/admin/system', allow('admin'), (ctx) => ({ storage: storageStatus(), events: storageEvents(), ai: aiStatus(), warnings: config.warnings, node: process.version, uptimeSec: Math.round(process.uptime()), users: ctx.d.users.length }));
  r.get('/api/admin/audit', allow('admin'), (ctx) => ctx.d.audit.slice(0, 200));
  r.get('/api/admin/users', allow('admin'), (ctx) => ctx.d.users.filter((u) => !['student', 'parent'].includes(u.role) || ctx.query.all).map((u) => ({ ...publicUser(u), active: u.active, lastLogin: u.lastLogin })));
  r.put('/api/admin/users/:id', allow('admin'), (ctx) => {
    const u = ctx.d.users.find((x) => x.id === ctx.params.id);
    if (!u) throw notFound();
    if (u.id === ctx.user.id && ctx.body.active === false) throw bad('You cannot deactivate your own account');
    if (ctx.body.active !== undefined) u.active = !!ctx.body.active;
    if (ctx.body.resetPassword) Object.assign(u, hashPassword('Welcome@123'), { mustChangePassword: true });
    audit(ctx, `Updated user ${u.username}${ctx.body.resetPassword ? ' (password reset)' : ''}`);
    return publicUser(u);
  });
  r.post('/api/admin/reset-demo', allow('admin'), (ctx) => {
    if (!config.demoMode) throw bad('Re-initialising is disabled (DEMO_MODE=false)');
    resetTenant(ctx.tenant);
    return { ok: true, message: 'Qampus re-initialised. Please sign in again.' };
  });

  // Go-live: remove starter person records, keep the institution structure, programmes, fees and staff logins
  r.post('/api/admin/clear-records', allow('admin'), (ctx) => {
    if (ctx.body.confirm !== 'CLEAR') throw bad('Type CLEAR to confirm');
    const d = ctx.d;
    const counts = { students: d.students.length, attendance: d.attendance.length, invoices: d.invoices.length };
    for (const k of ['students', 'attendance', 'condonations', 'submissions', 'marks', 'suppRegistrations', 'invoices', 'payments', 'applications', 'admissions', 'seating', 'qrSessions', 'examRegistrations', 'aiNotebooks', 'interviews', 'resumes', 'facultyAttendance']) d[k] = [];
    d.users = d.users.filter((u) => !['student', 'parent'].includes(u.role));
    d.rooms.forEach((rm) => { rm.occupants = []; });
    d.exams = d.exams.filter((e) => e.status !== 'published');
    audit(ctx, `Cleared starter records (${counts.students} students, ${counts.attendance} attendance entries, ${counts.invoices} invoices)`);
    flush(ctx.tenant);
    return { ok: true, cleared: counts };
  });

  // ---------- Ask Qampus (AI) ----------
  r.post('/api/ai/ask', async (ctx) => {
    require(ctx.body, ['question']);
    const q = String(ctx.body.question).slice(0, 500);
    rateLimit(`ai:${ctx.tenant}:${ctx.user.id}`, 20, 60 * 1000);
    const facts = buildFacts(ctx);
    return ask({ question: q, facts, role: ctx.user.role, fallback: (question) => ruleAnswer(question, facts, ctx.user.role) });
  });
}

function validatePassword(p) {
  if (typeof p !== 'string' || p.length < 8 || !/[A-Z]/.test(p) || !/[0-9]/.test(p)) throw bad('Password must be at least 8 characters with an uppercase letter and a number');
}
const pickFields = (o, keys) => Object.fromEntries(keys.filter((k) => o[k] !== undefined).map((k) => [k, o[k]]));

export function missedAttendance(ctx, days = 7) {
  const { d, user } = ctx;
  const out = [];
  const now = new Date();
  for (let back = 0; back <= days; back++) {
    const dt = new Date(now.getTime() - back * 86400000);
    const date = new Date(dt.getTime() + 5.5 * 3600 * 1000).toISOString().slice(0, 10);
    const dow = new Date(date + 'T00:00:00').getDay();
    if (dow === 0) continue;
    const istHour = new Date(dt.getTime() + 5.5 * 3600 * 1000).getUTCHours();
    for (const slot of d.timetable.filter((t) => t.day === dow && t.subjectId)) {
      if (back === 0 && slot.period + 8 >= istHour) continue; // period not over yet today
      if (user.role === 'faculty' && slot.facultyId !== user.facultyId) continue;
      if (user.role === 'hod' && d.sections.find((s) => s.id === slot.sectionId)?.deptId !== user.deptId) continue;
      if (['student', 'parent', 'accounts', 'warden', 'tpo'].includes(user.role)) continue;
      const done = d.attendance.some((a) => a.date === date && a.period === slot.period && a.sectionId === slot.sectionId);
      if (!done) out.push({ date, period: slot.period, sectionId: slot.sectionId, section: sectionLabel(d, slot.sectionId), subjectId: slot.subjectId, subject: d.subjects.find((s) => s.id === slot.subjectId)?.name, facultyId: slot.facultyId, faculty: d.faculty.find((f) => f.id === slot.facultyId)?.name });
    }
  }
  return out;
}

function buildFacts(ctx) {
  const { d, user } = ctx;
  if (['student', 'parent'].includes(user.role)) {
    const st = d.students.find((s) => s.id === user.studentId);
    const res = resultsFor(d, st.id);
    const exam = d.exams.find((e) => e.status === 'scheduled' && e.sectionIds.includes(st.sectionId));
    return {
      student: { name: st.name, rollNo: st.rollNo, section: sectionLabel(d, st.sectionId) },
      attendance: attendanceStatus(d, st),
      subjectAttendance: subjectWiseAttendance(d, st).map((s) => ({ subject: s.name, pct: s.pct, held: s.held })),
      cgpa: res.cgpa, backlogs: res.backlogs.map((b) => b.name),
      fees: feeStatus(d, st.id),
      upcomingExam: exam && { name: exam.name, eligibility: examEligibility(d, exam, st), schedule: exam.schedule.filter((x) => d.subjects.find((s) => s.id === x.subjectId)?.sectionId === st.sectionId).map((x) => ({ subject: d.subjects.find((s) => s.id === x.subjectId).name, date: x.date, session: x.session })) },
      hostel: st.hostelRoomId ? d.rooms.find((r) => r.id === st.hostelRoomId)?.number : null,
      transport: st.transport ? { route: d.routes.find((r) => r.id === st.transport.routeId)?.name, card: st.transport.cardNo } : null,
      openDrives: d.placementDrives.filter((p) => p.status === 'open').map((p) => `${p.company} (${p.role}) min CGPA ${p.minCgpa}`),
    };
  }
  const studs = visibleStudents(ctx);
  const st = studs.map((s) => ({ s, a: attendanceStatus(d, s) }));
  return {
    role: user.role,
    students: studs.length,
    averageAttendance: Math.round(st.reduce((x, y) => x + y.a.pct, 0) / (st.length || 1)),
    belowMinimum: st.filter((x) => x.a.status !== 'eligible').map((x) => `${x.s.rollNo} ${x.s.name} ${x.a.pct}%`).slice(0, 15),
    feeDue: studs.map((s) => ({ s, f: feeStatus(d, s.id) })).filter((x) => x.f.due > 0).map((x) => `${x.s.rollNo} ₹${x.f.due}`).slice(0, 15),
    totalFeeDue: studs.reduce((a, s) => a + feeStatus(d, s.id).due, 0),
    missedAttendanceEntries: missedAttendance(ctx).length,
    exams: d.exams.map((e) => `${e.name}: ${e.status}`),
    hostelOccupancy: `${d.rooms.reduce((a, r) => a + r.occupants.length, 0)}/${d.rooms.reduce((a, r) => a + r.capacity, 0)}`,
    openDrives: d.placementDrives.filter((p) => p.status === 'open').map((p) => p.company),
  };
}

const inr = (n) => '₹' + Number(n || 0).toLocaleString('en-IN');

export function ruleAnswer(q, f, role) {
  const t = q.toLowerCase();
  if (f.student) {
    if (/attend|short|condon|detain/.test(t)) {
      const low = f.subjectAttendance.filter((s) => s.pct < 75).map((s) => `${s.subject} (${s.pct}%)`);
      return `Overall attendance for ${f.student.name} is ${f.attendance.pct}% (${f.attendance.attended}/${f.attendance.held} periods) — status: ${f.attendance.status}.` + (low.length ? ` Subjects below 75%: ${low.join(', ')}.` : ' All subjects are at or above 75%.');
    }
    if (/fee|due|pay|balance/.test(t)) return `Total billed ${inr(f.fees.total)}, paid ${inr(f.fees.paid)}, balance ${inr(f.fees.due)}.` + (f.fees.examFeePending ? ' The exam fee is still pending — pay it to get the hall ticket.' : '') + (f.fees.overdueAmount ? ` Overdue: ${inr(f.fees.overdueAmount)}.` : '');
    if (/hall|ticket|exam|eligib/.test(t)) {
      if (!f.upcomingExam) return 'No upcoming examination is scheduled for your section.';
      const e = f.upcomingExam;
      return `${e.name}: first paper on ${e.schedule.map((x) => x.date).sort()[0]}. ` + (e.eligibility.eligible ? 'You are eligible — download the hall ticket from Examinations.' : `Hall ticket on hold: ${e.eligibility.reasons.join('; ')}.`);
    }
    if (/cgpa|gpa|result|backlog|mark/.test(t)) return `CGPA: ${f.cgpa ?? 'not yet available'}. ` + (f.backlogs.length ? `Backlogs: ${f.backlogs.join(', ')} — register for the supplementary exam.` : 'No backlogs.');
    if (/bus|transport|route/.test(t)) return f.transport ? `You are on ${f.transport.route}, card ${f.transport.card}.` : 'You are not registered for college transport.';
    if (/hostel|room/.test(t)) return f.hostel ? `You are allotted hostel room ${f.hostel}.` : 'You do not have a hostel allotment.';
    if (/placement|drive|job|company/.test(t)) return f.openDrives.length ? `Open drives: ${f.openDrives.join('; ')}.` : 'No open placement drives right now.';
    return `I can answer questions about attendance, fees, exams and hall tickets, results, hostel, transport and placements. Right now: attendance ${f.attendance.pct}%, fee balance ${inr(f.fees.due)}, CGPA ${f.cgpa ?? '—'}.`;
  }
  if (/attend|short|detain|condon/.test(t)) return `Average attendance is ${f.averageAttendance}%. ${f.belowMinimum.length} students below the minimum: ${f.belowMinimum.slice(0, 8).join(', ') || 'none'}. Missed attendance entries: ${f.missedAttendanceEntries}.`;
  if (/fee|due|collect/.test(t)) return `Outstanding fees: ${inr(f.totalFeeDue)}. Top dues: ${f.feeDue.slice(0, 6).join(', ') || 'none'}.`;
  if (/exam|result/.test(t)) return `Exams: ${f.exams.join(' | ')}.`;
  if (/hostel/.test(t)) return `Hostel occupancy: ${f.hostelOccupancy} beds.`;
  if (/placement|drive/.test(t)) return `Open drives: ${f.openDrives.join(', ') || 'none'}.`;
  return `You manage ${f.students} students as ${role}. Average attendance ${f.averageAttendance}%, outstanding fees ${inr(f.totalFeeDue)}, ${f.missedAttendanceEntries} missed attendance entries. Ask about attendance, fees, exams, hostel or placements.`;
}

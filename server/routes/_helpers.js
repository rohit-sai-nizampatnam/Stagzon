import { forbidden, notFound, bad } from '../lib/router.js';
import { save } from '../lib/db.js';

export const today = () => new Date(Date.now() + 5.5 * 3600 * 1000).toISOString().slice(0, 10);

export function audit(ctx, action) {
  ctx.d.audit.unshift({ at: new Date().toISOString(), user: ctx.user?.username || 'system', role: ctx.user?.role, action });
  if (ctx.d.audit.length > 500) ctx.d.audit.length = 500;
  save(ctx.tenant);
}

export const persist = (ctx) => save(ctx.tenant);

export function getStudent(ctx, studentId) {
  const st = ctx.d.students.find((s) => s.id === studentId || s.rollNo === studentId);
  if (!st) throw notFound('Student not found');
  assertStudentAccess(ctx, st);
  return st;
}

// Row-level access: students/parents see only themselves, HOD own dept, faculty own sections
export function assertStudentAccess(ctx, st) {
  const u = ctx.user;
  if (['student', 'parent'].includes(u.role) && u.studentId !== st.id) throw forbidden('You can only view your own records');
  if (u.role === 'hod' && u.deptId !== st.deptId) throw forbidden('Student belongs to another department');
  if (u.role === 'faculty' && !facultySectionIds(ctx).includes(st.sectionId)) throw forbidden('You do not teach this student');
}

export const facultySectionIds = (ctx) =>
  [...new Set(ctx.d.subjects.filter((s) => s.facultyId === ctx.user.facultyId).map((s) => s.sectionId))];

export function visibleStudents(ctx) {
  const u = ctx.user;
  const all = ctx.d.students.filter((s) => s.status !== 'deleted');
  if (['student', 'parent'].includes(u.role)) return all.filter((s) => s.id === u.studentId);
  if (u.role === 'hod') return all.filter((s) => s.deptId === u.deptId);
  if (u.role === 'faculty') { const secs = facultySectionIds(ctx); return all.filter((s) => secs.includes(s.sectionId)); }
  return all;
}

export function visibleSubjects(ctx, { currentOnly = true } = {}) {
  const u = ctx.user;
  let subs = ctx.d.subjects.filter((s) => !currentOnly || s.current);
  if (u.role === 'faculty') return subs.filter((s) => s.facultyId === u.facultyId);
  if (u.role === 'hod') return subs.filter((s) => ctx.d.sections.find((x) => x.id === s.sectionId)?.deptId === u.deptId);
  if (['student', 'parent'].includes(u.role)) {
    const st = ctx.d.students.find((s) => s.id === u.studentId);
    return subs.filter((s) => s.sectionId === st.sectionId);
  }
  return subs;
}

export function require(body, fields) {
  const missing = fields.filter((f) => body[f] === undefined || body[f] === null || body[f] === '');
  if (missing.length) throw bad(`Missing required field(s): ${missing.join(', ')}`, { missing });
}

export const sectionLabel = (d, id) => d.sections.find((s) => s.id === id)?.label || '—';
export const subjectName = (d, id) => { const s = d.subjects.find((x) => x.id === id); return s ? `${s.code} · ${s.name}` : '—'; };
export const facultyName = (d, id) => d.faculty.find((f) => f.id === id)?.name || '—';

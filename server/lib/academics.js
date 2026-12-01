// Business rules shared by modules: attendance %, detention, grades, SGPA/CGPA,
// backlogs, hall-ticket eligibility, fee dues, placement eligibility.

export const regulationFor = (d, student) => {
  const prog = d.programmes.find((p) => p.id === student.programmeId);
  return d.regulations.find((r) => r.id === prog?.regulationId) || d.regulations[0];
};

export function attendanceFor(d, studentId, { subjectId } = {}) {
  const st = d.students.find((s) => s.id === studentId);
  if (!st) return null;
  const rows = d.attendance.filter((a) => a.sectionId === st.sectionId && (!subjectId || a.subjectId === subjectId));
  const held = rows.length;
  const absent = rows.filter((a) => a.absentees.includes(studentId)).length;
  const attended = held - absent;
  const pct = held ? Math.round((attended / held) * 1000) / 10 : 100;
  return { held, attended, absent, pct };
}

export function attendanceStatus(d, student) {
  const reg = regulationFor(d, student);
  const a = attendanceFor(d, student.id);
  let status = 'eligible';
  if (a.pct < reg.condonationMin) status = 'detained';
  else if (a.pct < reg.minAttendance) status = 'condonation';
  return { ...a, status, min: reg.minAttendance, condonationMin: reg.condonationMin };
}

export function subjectWiseAttendance(d, student) {
  return d.subjects
    .filter((s) => s.sectionId === student.sectionId && s.current)
    .map((s) => ({ subjectId: s.id, code: s.code, name: s.name, ...attendanceFor(d, student.id, { subjectId: s.id }) }));
}

export function gradeFor(reg, internal, external, absent) {
  if (absent) return { total: internal || 0, grade: 'AB', points: 0, pass: false };
  const total = (internal || 0) + (external || 0);
  const pct = (total / (reg.internalMax + reg.externalMax)) * 100;
  const pass = external >= reg.externalPassMin && pct >= reg.totalPassMin;
  if (!pass) return { total, grade: 'F', points: 0, pass: false };
  const g = reg.grades.find((x) => pct >= x.min);
  return { total, grade: g.grade, points: g.points, pass: true };
}

// Results for a student across published exams. Supplementary passes clear backlogs.
export function resultsFor(d, studentId) {
  const st = d.students.find((s) => s.id === studentId);
  const reg = regulationFor(d, st);
  const published = d.exams.filter((e) => e.status === 'published');
  const bySubject = new Map(); // latest attempt per subject
  const exams = [];
  for (const ex of published) {
    const rows = d.marks.filter((m) => m.examId === ex.id && m.studentId === studentId);
    if (!rows.length) continue;
    const subjects = rows.map((m) => {
      const sub = d.subjects.find((s) => s.id === m.subjectId);
      const g = gradeFor(reg, m.internal, m.external, m.absent);
      const res = { subjectId: sub.id, code: sub.code, name: sub.name, credits: sub.credits, sem: sub.sem, internal: m.internal, external: m.external, ...g, examType: ex.type };
      const prev = bySubject.get(sub.id);
      if (!prev || res.pass || !prev.pass) bySubject.set(sub.id, res);
      return res;
    });
    const cr = subjects.reduce((a, s) => a + s.credits, 0);
    const sgpa = cr ? subjects.reduce((a, s) => a + s.credits * s.points, 0) / cr : 0;
    exams.push({ examId: ex.id, name: ex.name, type: ex.type, publishedAt: ex.publishedAt, subjects, sgpa: Math.round(sgpa * 100) / 100, passed: subjects.every((s) => s.pass) });
  }
  const latest = [...bySubject.values()];
  const totalCr = latest.reduce((a, s) => a + s.credits, 0);
  const cgpa = totalCr ? latest.reduce((a, s) => a + s.credits * s.points, 0) / totalCr : null;
  const backlogs = latest.filter((s) => !s.pass);
  return { exams, cgpa: cgpa === null ? null : Math.round(cgpa * 100) / 100, backlogs, creditsEarned: latest.filter((s) => s.pass).reduce((a, s) => a + s.credits, 0) };
}

export function feeStatus(d, studentId) {
  const inv = d.invoices.filter((i) => i.studentId === studentId);
  const today = new Date().toISOString().slice(0, 10);
  const total = inv.reduce((a, i) => a + i.amount, 0);
  const paid = inv.reduce((a, i) => a + i.paid, 0);
  const overdue = inv.filter((i) => i.paid < i.amount && i.dueDate < today);
  const examFeeDue = inv.filter((i) => /exam fee/i.test(i.title) && i.paid < i.amount);
  return { total, paid, due: total - paid, overdueAmount: overdue.reduce((a, i) => a + i.amount - i.paid, 0), overdueCount: overdue.length, examFeePending: examFeeDue.length > 0 };
}

// Hall ticket eligibility: attendance (with condonation), exam fee paid, tuition not overdue
export function examEligibility(d, exam, student) {
  const reasons = [];
  const att = attendanceStatus(d, student);
  const condoned = d.condonations.some((c) => c.studentId === student.id && c.examId === exam.id);
  if (exam.type === 'regular') {
    if (att.status === 'detained') reasons.push(`Detained: attendance ${att.pct}% is below ${att.condonationMin}%`);
    else if (att.status === 'condonation' && !condoned) reasons.push(`Attendance ${att.pct}% needs condonation (below ${att.min}%)`);
    else if (condoned && d.invoices.some((i) => i.studentId === student.id && /condonation/i.test(i.title) && i.paid < i.amount)) reasons.push('Condonation fee not paid');
  }
  const fees = feeStatus(d, student.id);
  if (fees.examFeePending && exam.type === 'regular') reasons.push('Exam fee not paid');
  if (fees.overdueAmount > 0) reasons.push(`Overdue fee ₹${fees.overdueAmount.toLocaleString('en-IN')}`);
  if (exam.type === 'supplementary') {
    const reg = d.suppRegistrations.find((r) => r.examId === exam.id && r.studentId === student.id);
    if (!reg) reasons.push('Not registered for this supplementary exam');
    else if (!reg.paid) reasons.push('Supplementary fee not paid');
  }
  return { eligible: reasons.length === 0, reasons, attendance: att, condoned, fees };
}

export function placementEligibility(d, drive, student) {
  const reasons = [];
  const res = resultsFor(d, student.id);
  if (!drive.programmeIds.includes(student.programmeId)) reasons.push('Branch not eligible');
  if (!drive.years.includes(student.year)) reasons.push(`Only year ${drive.years.join('/')} students`);
  if (res.cgpa === null) reasons.push('No published CGPA yet');
  else if (res.cgpa < drive.minCgpa) reasons.push(`CGPA ${res.cgpa} below ${drive.minCgpa}`);
  if (res.backlogs.length > drive.maxBacklogs) reasons.push(`${res.backlogs.length} active backlog(s), max ${drive.maxBacklogs}`);
  if (drive.status !== 'open') reasons.push('Drive closed');
  return { eligible: reasons.length === 0, reasons, cgpa: res.cgpa, backlogs: res.backlogs.length };
}

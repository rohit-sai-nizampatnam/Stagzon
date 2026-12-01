// Module 9: Analytics & Reports, plus AI features for students, faculty and leadership.
import { allow } from '../lib/auth.js';
import { bad, notFound, forbidden } from '../lib/router.js';
import { uid } from '../lib/db.js';
import { generate } from '../lib/ai.js';
import { attendanceStatus, resultsFor, feeStatus, placementEligibility } from '../lib/academics.js';
import * as tk from '../lib/textkit.js';
import { audit, today, visibleStudents, require, sectionLabel, visibleSubjects, persist } from './_helpers.js';
import { missedAttendance } from './core.js';

const LEADERS = ['admin', 'principal'];

function deptReport(ctx) {
  const { d } = ctx;
  let depts = d.departments;
  if (ctx.user.role === 'hod') depts = depts.filter((x) => x.id === ctx.user.deptId);
  return depts.filter((dep) => d.students.some((s) => s.deptId === dep.id)).map((dep) => {
    const studs = d.students.filter((s) => s.deptId === dep.id && s.status === 'active');
    const att = studs.map((s) => attendanceStatus(d, s));
    const res = studs.map((s) => resultsFor(d, s.id));
    const withCgpa = res.filter((x) => x.cgpa !== null);
    const ids = new Set(studs.map((s) => s.id));
    const inv = d.invoices.filter((i) => ids.has(i.studentId));
    const billed = inv.reduce((a, i) => a + i.amount, 0);
    const collected = inv.reduce((a, i) => a + i.paid, 0);
    return {
      deptId: dep.id, code: dep.code, name: dep.name,
      students: studs.length,
      faculty: d.faculty.filter((f) => f.deptId === dep.id).length,
      avgAttendance: att.length ? Math.round((att.reduce((a, x) => a + x.pct, 0) / att.length) * 10) / 10 : 0,
      shortage: att.filter((x) => x.status !== 'eligible').length,
      avgCgpa: withCgpa.length ? Math.round((withCgpa.reduce((a, x) => a + x.cgpa, 0) / withCgpa.length) * 100) / 100 : null,
      passPct: withCgpa.length ? Math.round((withCgpa.filter((x) => !x.backlogs.length).length / withCgpa.length) * 100) : null,
      backlogs: res.reduce((a, x) => a + x.backlogs.length, 0),
      feeCollectionPct: billed ? Math.round((collected / billed) * 100) : 0,
      feeDue: billed - collected,
      placed: d.applications.filter((a) => ids.has(a.studentId) && a.status === 'selected').length,
      syllabusCoverage: (() => { const subs = d.subjects.filter((s) => s.current && d.sections.find((x) => x.id === s.sectionId)?.deptId === dep.id && s.syllabus); const all = subs.flatMap((s) => s.syllabus); return all.length ? Math.round((all.filter((u) => u.covered).length / all.length) * 100) : 0; })(),
    };
  });
}

function weeklyAttendance(ctx) {
  const { d } = ctx;
  const ids = new Set(visibleStudents(ctx).map((s) => s.sectionId));
  const weeks = new Map();
  for (const a of d.attendance) {
    if (!ids.has(a.sectionId)) continue;
    const dt = new Date(a.date + 'T00:00:00');
    const monday = new Date(dt.getTime() - ((dt.getDay() + 6) % 7) * 86400000).toISOString().slice(0, 10);
    const w = weeks.get(monday) || { week: monday, present: 0, total: 0 };
    w.present += a.total - a.absentees.length;
    w.total += a.total;
    weeks.set(monday, w);
  }
  return [...weeks.values()].sort((a, b) => a.week.localeCompare(b.week)).map((w) => ({ week: w.week, pct: Math.round((w.present / w.total) * 1000) / 10 }));
}

export default function insights(r) {
  r.get('/api/reports/overview', allow(['admin', 'principal', 'hod', 'examcell', 'accounts']), (ctx) => {
    const { d } = ctx;
    const studs = visibleStudents(ctx);
    const cg = studs.map((s) => resultsFor(d, s.id).cgpa).filter((x) => x !== null);
    const buckets = [['< 5', 0, 5], ['5–6', 5, 6], ['6–7', 6, 7], ['7–8', 7, 8], ['8–9', 8, 9], ['9–10', 9, 10.01]].map(([label, lo, hi]) => ({ label, count: cg.filter((x) => x >= lo && x < hi).length }));
    const att = studs.map((s) => attendanceStatus(d, s));
    const attBuckets = [['< 65%', 0, 65], ['65–75%', 65, 75], ['75–85%', 75, 85], ['85–95%', 85, 95], ['≥ 95%', 95, 101]].map(([label, lo, hi]) => ({ label, count: att.filter((x) => x.pct >= lo && x.pct < hi).length }));
    const sections = [...new Set(studs.map((s) => s.sectionId))].map((sid) => {
      const ss = studs.filter((s) => s.sectionId === sid);
      const a = ss.map((s) => attendanceStatus(d, s).pct);
      return { section: sectionLabel(d, sid), students: ss.length, avgAttendance: Math.round((a.reduce((x, y) => x + y, 0) / a.length) * 10) / 10 };
    });
    const toppers = studs.map((s) => ({ rollNo: s.rollNo, name: s.name, section: sectionLabel(d, s.sectionId), cgpa: resultsFor(d, s.id).cgpa })).filter((x) => x.cgpa !== null).sort((a, b) => b.cgpa - a.cgpa).slice(0, 5);
    return { departments: deptReport(ctx), cgpaDistribution: buckets, attendanceDistribution: attBuckets, weeklyAttendance: weeklyAttendance(ctx), sections, toppers, generatedAt: new Date().toISOString() };
  });

  r.get('/api/reports/department', allow(['admin', 'principal', 'hod']), (ctx) => deptReport(ctx));

  // CSV export (works offline in Excel)
  r.get('/api/reports/export/:kind', allow(['admin', 'principal', 'hod', 'examcell', 'accounts']), (ctx) => {
    const { d } = ctx;
    const studs = visibleStudents(ctx);
    let rows;
    if (ctx.params.kind === 'attendance') rows = [['Roll No', 'Name', 'Section', 'Held', 'Attended', '%', 'Status'], ...studs.map((s) => { const a = attendanceStatus(d, s); return [s.rollNo, s.name, sectionLabel(d, s.sectionId), a.held, a.attended, a.pct, a.status]; })];
    else if (ctx.params.kind === 'fees') rows = [['Roll No', 'Name', 'Section', 'Billed', 'Paid', 'Due', 'Overdue'], ...studs.map((s) => { const f = feeStatus(d, s.id); return [s.rollNo, s.name, sectionLabel(d, s.sectionId), f.total, f.paid, f.due, f.overdueAmount]; })];
    else if (ctx.params.kind === 'results') rows = [['Roll No', 'Name', 'Section', 'CGPA', 'Backlogs', 'Credits'], ...studs.map((s) => { const x = resultsFor(d, s.id); return [s.rollNo, s.name, sectionLabel(d, s.sectionId), x.cgpa ?? '', x.backlogs.length, x.creditsEarned]; })];
    else throw notFound('Unknown report');
    ctx.raw = { type: 'text/csv; charset=utf-8', filename: `${ctx.params.kind}-${today()}.csv`, body: rows.map((r2) => r2.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(',')).join('\n') };
  });

  // ---------- AI for leadership ----------
  r.get('/api/ai/insights', allow(LEADERS.concat('hod')), async (ctx) => {
    const depts = deptReport(ctx);
    const missed = missedAttendance(ctx).length;
    const facts = { depts, missedAttendanceEntries: missed };
    const fallback = () => {
      const items = [];
      for (const dp of depts) {
        if (dp.avgAttendance < 80) items.push({ level: 'high', area: 'Attendance', text: `${dp.code}: average attendance ${dp.avgAttendance}% with ${dp.shortage} students short — review with class teachers.` });
        if (dp.feeCollectionPct < 85) items.push({ level: 'medium', area: 'Fees', text: `${dp.code}: only ${dp.feeCollectionPct}% fees collected (₹${dp.feeDue.toLocaleString('en-IN')} due) — send reminders before hall tickets.` });
        if (dp.backlogs > 0) items.push({ level: 'medium', area: 'Results', text: `${dp.code}: ${dp.backlogs} backlog(s) — schedule remedial classes before supplementary exams.` });
        if (dp.syllabusCoverage < 60) items.push({ level: 'medium', area: 'Academics', text: `${dp.code}: syllabus coverage ${dp.syllabusCoverage}% with exams ~2 weeks away.` });
      }
      if (missed) items.push({ level: 'low', area: 'Compliance', text: `${missed} timetable periods have no attendance entered in the last 7 days.` });
      const best = depts.slice().sort((a, b) => b.avgAttendance - a.avgAttendance)[0];
      if (best) items.push({ level: 'info', area: 'Highlight', text: `${best.code} leads attendance at ${best.avgAttendance}%.` });
      return { headline: `${items.filter((x) => x.level === 'high').length} high-priority and ${items.filter((x) => x.level === 'medium').length} medium-priority items need attention.`, items };
    };
    return generate({ task: 'Write management insights for a college principal from department KPIs. Prioritise risks.', input: JSON.stringify(facts), shape: '{"headline":"string","items":[{"level":"high|medium|low|info","area":"string","text":"string"}]}', fallback });
  });

  // ---------- AI for faculty ----------
  r.post('/api/ai/question-paper', allow(['faculty', 'hod', 'examcell', 'admin', 'principal']), async (ctx) => {
    const sub = visibleSubjects(ctx).find((s) => s.id === ctx.body.subjectId) || (['examcell', 'admin', 'principal'].includes(ctx.user.role) && ctx.d.subjects.find((s) => s.id === ctx.body.subjectId));
    if (!sub) throw notFound('Subject not found');
    const units = (sub.syllabus || []).filter((u) => !ctx.body.coveredOnly || u.covered);
    if (!units.length) throw bad('No syllabus units available');
    const fallback = () => {
      const verbs = { Remember: ['Define', 'List', 'State'], Understand: ['Explain', 'Describe', 'Summarise'], Apply: ['Apply', 'Solve', 'Demonstrate'], Analyze: ['Compare', 'Analyse', 'Differentiate'] };
      const levels = Object.keys(verbs);
      const partA = units.flatMap((u, i) => [0, 1].map((k) => ({ q: `${verbs[levels[(i + k) % 2]][k]} the key ideas of ${u.title.replace(/^Unit \d+: /, '')}.`, unit: u.unit, marks: 2, bloom: levels[(i + k) % 2] }))).slice(0, 10);
      const partB = units.map((u, i) => ({ q: `${verbs[levels[2 + (i % 2)]][i % 3]} ${u.title.replace(/^Unit \d+: /, '').toLowerCase()} with a suitable example. (OR) ${verbs.Understand[i % 3]} its practical significance.`, unit: u.unit, marks: 10, bloom: levels[2 + (i % 2)] }));
      return { title: `${sub.code} — ${sub.name}: Model Question Paper`, duration: '3 hours', maxMarks: 60, partA: partA.slice(0, 10), partB: partB.slice(0, 5) };
    };
    const out = await generate({ task: 'Create a university model question paper (Part A: 10 x 2 marks, Part B: 5 x 8 marks with internal choice) from the syllabus units. Tag Bloom levels.', input: JSON.stringify({ subject: sub.name, units }), shape: '{"title":"string","duration":"string","maxMarks":60,"partA":[{"q":"string","unit":1,"marks":2,"bloom":"string"}],"partB":[{"q":"string","unit":1,"marks":8,"bloom":"string"}]}', fallback });
    audit(ctx, `Generated question paper for ${sub.code}`);
    return out;
  });

  // ---------- AI for students ----------
  // Study notebooks: upload/paste notes or document text, then summary / quiz / flashcards / chat
  r.get('/api/ai/notebooks', allow('student'), (ctx) => ctx.d.aiNotebooks.filter((n) => n.studentId === ctx.user.studentId).map(({ text, ...n }) => ({ ...n, chars: text.length })));
  r.get('/api/ai/notebooks/:id', allow('student'), (ctx) => {
    const nb = ctx.d.aiNotebooks.find((n) => n.id === ctx.params.id && n.studentId === ctx.user.studentId);
    if (!nb) throw notFound('Notebook not found');
    return nb;
  });
  r.post('/api/ai/notebooks', allow('student'), (ctx) => {
    require(ctx.body, ['title', 'text']);
    const text = String(ctx.body.text);
    if (text.length < 200) throw bad('Add at least 200 characters of notes or document text');
    if (text.length > 200000) throw bad('Document too large (max ~200,000 characters)');
    const mine = ctx.d.aiNotebooks.filter((n) => n.studentId === ctx.user.studentId);
    if (mine.length >= 20) throw bad('Notebook limit reached (20). Delete an old notebook first.');
    const nb = { id: uid('nb'), studentId: ctx.user.studentId, title: String(ctx.body.title).slice(0, 120), sourceName: ctx.body.sourceName || 'Pasted notes', text, createdAt: new Date().toISOString(), chat: [] };
    ctx.d.aiNotebooks.push(nb);
    persist(ctx);
    return { id: nb.id, title: nb.title };
  });
  r.delete('/api/ai/notebooks/:id', allow('student'), (ctx) => {
    ctx.d.aiNotebooks = ctx.d.aiNotebooks.filter((n) => !(n.id === ctx.params.id && n.studentId === ctx.user.studentId));
    persist(ctx);
    return { ok: true };
  });
  r.post('/api/ai/notebooks/:id/:tool', allow('student'), async (ctx) => {
    const nb = ctx.d.aiNotebooks.find((n) => n.id === ctx.params.id && n.studentId === ctx.user.studentId);
    if (!nb) throw notFound('Notebook not found');
    const tool = ctx.params.tool;
    if (tool === 'summary') return generate({ task: 'Summarise these study notes for exam revision', input: nb.text, shape: '{"summary":["bullet"],"keyTerms":["term"]}', fallback: () => ({ summary: tk.summarize(nb.text, 6), keyTerms: tk.keywords(nb.text, 10) }) });
    if (tool === 'quiz') return generate({ task: 'Create 5 multiple-choice questions (4 options, index of correct answer) from these notes', input: nb.text, shape: '{"questions":[{"question":"string","options":["a","b","c","d"],"answer":0,"explanation":"string"}]}', fallback: () => ({ questions: tk.quiz(nb.text, 5) }) });
    if (tool === 'flashcards') return generate({ task: 'Create 8 revision flashcards from these notes', input: nb.text, shape: '{"cards":[{"front":"string","back":"string"}]}', fallback: () => ({ cards: tk.flashcards(nb.text, 8) }) });
    if (tool === 'chat') {
      require(ctx.body, ['question']);
      const q = String(ctx.body.question).slice(0, 400);
      const out = await generate({ task: `Answer the student's question using ONLY the document. If not in the document say so. Question: ${q}`, input: nb.text, shape: '{"answer":"string","quotes":["short supporting sentence"]}', fallback: () => { const hits = tk.retrieve(nb.text, q, 3); return { answer: hits.length ? `From your document: ${hits[0]}` : 'I could not find this in the document. Try different keywords.', quotes: hits }; } });
      nb.chat.push({ q, a: out.answer, at: new Date().toISOString(), source: out.source });
      nb.chat = nb.chat.slice(-30);
      persist(ctx);
      return out;
    }
    throw notFound('Unknown notebook tool');
  });

  // AI mock interview
  const QBANK = {
    'Software Engineer': ['Tell me about yourself and why you chose computer science.', 'Explain the difference between a process and a thread.', 'How would you find a duplicate in an array of n+1 integers?', 'Describe a project where you debugged a difficult problem.', 'What happens when you type a URL into a browser?'],
    'Data Analyst': ['Tell me about yourself.', 'How do you handle missing values in a dataset?', 'Explain the difference between INNER JOIN and LEFT JOIN.', 'Describe a time you turned data into a decision.', 'What metrics would you track for an online store?'],
    'Core Engineer': ['Tell me about yourself.', 'Explain a project from your core branch in detail.', 'What safety considerations apply in your field?', 'Describe a time you worked in a team under a deadline.', 'Where do you see yourself in five years?'],
    'Business Analyst': ['Tell me about yourself.', 'How would you size the market for EV chargers in Hyderabad?', 'Describe a time you persuaded someone with data.', 'What is a SWOT analysis? Give an example.', 'Why should we hire you?'],
  };
  r.post('/api/ai/interview/start', allow('student'), (ctx) => {
    const role = QBANK[ctx.body.role] ? ctx.body.role : 'Software Engineer';
    const iv = { id: uid('iv'), studentId: ctx.user.studentId, role, questions: QBANK[role], answers: [], startedAt: new Date().toISOString() };
    ctx.d.interviews.push(iv);
    persist(ctx);
    return { id: iv.id, role, question: iv.questions[0], index: 0, total: iv.questions.length };
  });
  r.post('/api/ai/interview/:id/answer', allow('student'), async (ctx) => {
    const iv = ctx.d.interviews.find((x) => x.id === ctx.params.id && x.studentId === ctx.user.studentId);
    if (!iv) throw notFound('Interview not found');
    const idx = iv.answers.length;
    if (idx >= iv.questions.length) throw bad('Interview already finished');
    const answer = String(ctx.body.answer || '').trim();
    if (answer.length < 10) throw bad('Please type a fuller answer (at least a sentence)');
    const question = iv.questions[idx];
    const fallback = () => {
      const w = answer.split(/\s+/).length;
      let score = Math.min(4, Math.floor(w / 25));
      const tips = [];
      if (/example|project|when i|for instance|built|led/i.test(answer)) score += 2; else tips.push('Add a concrete example from a project or internship.');
      if (/result|improv|reduc|increas|%|\d/.test(answer)) score += 2; else tips.push('Quantify the outcome (numbers, % improvement).');
      if (/because|therefore|so that|which means/i.test(answer)) score += 1; else tips.push('Explain your reasoning, not just the conclusion.');
      if (w > 220) { score -= 1; tips.push('Keep it under 2 minutes — trim to the key points.'); }
      if (w < 30) tips.push('Answer is very short; aim for 60–150 words.');
      return { score: Math.max(1, Math.min(10, score + 1)), feedback: tips.length ? tips : ['Clear, structured answer. Good job.'], improved: 'Use STAR: Situation → Task → Action → Result.' };
    };
    const fb = await generate({ task: `Score this mock interview answer for a ${iv.role} role out of 10 and give 2–3 short feedback tips and an improved version. Question: ${question}`, input: answer, shape: '{"score":7,"feedback":["tip"],"improved":"string"}', fallback });
    iv.answers.push({ question, answer, ...fb });
    persist(ctx);
    const done = iv.answers.length >= iv.questions.length;
    return { feedback: fb, next: done ? null : { question: iv.questions[idx + 1], index: idx + 1, total: iv.questions.length }, finished: done, overall: done ? Math.round((iv.answers.reduce((a, x) => a + (Number(x.score) || 0), 0) / iv.answers.length) * 10) / 10 : undefined };
  });

  // AI resume builder
  r.post('/api/ai/resume', allow('student'), async (ctx) => {
    const { d } = ctx;
    const st = d.students.find((s) => s.id === ctx.user.studentId);
    const res = resultsFor(d, st.id);
    const b = ctx.body;
    const base = { name: st.name, email: st.email, phone: st.phone, programme: d.programmes.find((p) => p.id === st.programmeId)?.name, institution: d.tenant.name, cgpa: res.cgpa, year: st.year, skills: (b.skills || '').split(',').map((x) => x.trim()).filter(Boolean), projects: (b.projects || '').split('\n').map((x) => x.trim()).filter(Boolean), achievements: (b.achievements || '').split('\n').map((x) => x.trim()).filter(Boolean), targetRole: b.targetRole || 'Graduate Engineer' };
    if (!base.skills.length) throw bad('Add at least one skill');
    const fallback = () => ({ summary: `${base.programme} student (Year ${base.year}) at ${base.institution}${base.cgpa ? ` with a CGPA of ${base.cgpa}` : ''}, seeking a ${base.targetRole} role. Skilled in ${base.skills.slice(0, 4).join(', ')}.`, bullets: base.projects.map((p) => `Built ${p.replace(/^built\s+/i, '')}, applying ${base.skills[0]} to deliver a working solution.`) });
    const ai = await generate({ task: 'Write a 2-line professional resume summary and one strong action-verb bullet per project for an Indian college student. Do not invent facts.', input: JSON.stringify(base), shape: '{"summary":"string","bullets":["string"]}', fallback });
    const resume = { ...base, ...ai, updatedAt: new Date().toISOString() };
    ctx.d.resumes = ctx.d.resumes.filter((x) => x.studentId !== st.id).concat({ studentId: st.id, ...resume });
    persist(ctx);
    return resume;
  });

  // Job-specific skill assessment (server-side scoring, answers never sent to client)
  const ASSESS = {
    'Aptitude': [['A train 150 m long passes a pole in 15 s. Its speed in km/h?', ['36', '40', '54', '45'], 0], ['If 20% of x is 50, x is', ['200', '250', '150', '300'], 1], ['Next in series 2, 6, 12, 20, ?', ['28', '30', '32', '26'], 1], ['A shop gives 10% then 10% discount. Net discount?', ['20%', '19%', '21%', '18%'], 1], ['Average of first 10 natural numbers', ['5', '5.5', '6', '4.5'], 1]],
    'SQL': [['Which clause filters groups?', ['WHERE', 'HAVING', 'ORDER BY', 'LIMIT'], 1], ['Which join returns all rows from the left table?', ['INNER', 'LEFT', 'RIGHT', 'CROSS'], 1], ['COUNT(*) counts', ['non-null values', 'all rows', 'distinct rows', 'columns'], 1], ['Primary key allows NULL?', ['Yes', 'No', 'Only one', 'Depends on DB'], 1], ['Which removes table data but keeps structure?', ['DROP', 'DELETE all / TRUNCATE', 'ALTER', 'REMOVE'], 1]],
    'Data Structures': [['Stack follows', ['FIFO', 'LIFO', 'Random', 'Priority'], 1], ['Binary search needs', ['sorted array', 'linked list', 'hash map', 'heap'], 0], ['Average lookup in a hash table', ['O(n)', 'O(log n)', 'O(1)', 'O(n log n)'], 2], ['BFS uses a', ['stack', 'queue', 'heap', 'tree'], 1], ['Height of a balanced BST with n nodes', ['O(n)', 'O(log n)', 'O(1)', 'O(n²)'], 1]],
    'Python': [['Output of len({1,1,2})', ['3', '2', '1', 'Error'], 1], ['Immutable type', ['list', 'dict', 'tuple', 'set'], 2], ['Keyword to define a generator value', ['return', 'yield', 'gen', 'async'], 1], ['[i*i for i in range(3)]', ['[0,1,4]', '[1,4,9]', '[0,1,2]', '[1,2,3]'], 0], ['Which is NOT a valid name', ['_x', 'x1', '1x', 'X'], 2]],
  };
  r.get('/api/ai/assessments', allow('student'), () => Object.entries(ASSESS).map(([skill, qs]) => ({ skill, questions: qs.map(([q, o], i) => ({ i, q, options: o })) })));
  r.post('/api/ai/assessments/:skill', allow('student'), (ctx) => {
    const qs = ASSESS[ctx.params.skill];
    if (!qs) throw notFound('Unknown assessment');
    const ans = ctx.body.answers || [];
    if (ans.length !== qs.length) throw bad(`Answer all ${qs.length} questions`);
    const correct = qs.reduce((a, [, , c], i) => a + (Number(ans[i]) === c ? 1 : 0), 0);
    const pct = Math.round((correct / qs.length) * 100);
    audit(ctx, `Skill assessment ${ctx.params.skill}: ${pct}%`);
    return { skill: ctx.params.skill, correct, total: qs.length, pct, level: pct >= 80 ? 'Job-ready' : pct >= 60 ? 'Intermediate' : 'Needs practice', review: qs.map(([q, o, c], i) => ({ q, yours: o[ans[i]], correct: o[c], ok: Number(ans[i]) === c })) };
  });

  // Job-readiness: combines CGPA, assessments and eligible drives
  r.get('/api/ai/readiness', allow('student'), (ctx) => {
    const { d } = ctx;
    const st = d.students.find((s) => s.id === ctx.user.studentId);
    const res = resultsFor(d, st.id);
    const drives = d.placementDrives.filter((p) => p.status === 'open').map((p) => ({ company: p.company, role: p.role, ...placementEligibility(d, p, st) }));
    const assessments = d.audit.filter((a) => a.user === ctx.user.username && a.action.startsWith('Skill assessment')).slice(0, 8).map((a) => a.action.replace('Skill assessment ', ''));
    return { cgpa: res.cgpa, backlogs: res.backlogs.length, eligibleDrives: drives.filter((x) => x.eligible).length, drives, assessments, interviews: d.interviews.filter((i) => i.studentId === st.id && i.answers.length).length, resume: !!d.resumes.find((x) => x.studentId === st.id) };
  });
}

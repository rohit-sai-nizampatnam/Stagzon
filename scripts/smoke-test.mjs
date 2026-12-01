// End-to-end API smoke test: every module, every role, and the fallback/error paths.
// Usage: npm test   (starts its own server on port 3199 with a temp data folder)
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const PORT = 3199;
const BASE = `http://127.0.0.1:${PORT}`;
const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'stag-'));
const srv = spawn(process.execPath, ['server/index.js'], { env: { ...process.env, PORT: String(PORT), DATA_DIR: dataDir, JWT_SECRET: 'test-secret-test-secret-123', AWS_BEARER_TOKEN_BEDROCK: process.env.TEST_BEDROCK ? process.env.AWS_BEARER_TOKEN_BEDROCK : '' }, stdio: ['ignore', 'pipe', 'pipe'] });
let serverLog = '';
srv.stdout.on('data', (b) => { serverLog += b; });
srv.stderr.on('data', (b) => { serverLog += b; });

let pass = 0, fail = 0;
const failures = [];
const check = (name, cond, extra = '') => { if (cond) pass++; else { fail++; failures.push(`${name} ${extra}`); } };

async function call(method, url, body, token) {
  const res = await fetch(BASE + url, { method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: body ? JSON.stringify(body) : undefined });
  const text = await res.text();
  let json; try { json = JSON.parse(text); } catch { json = text; }
  return { status: res.status, json };
}
const login = async (username, tenant = 'MRV', password = 'Mrv@2026') => (await call('POST', '/api/auth/login', { tenant, username, password })).json.token;

async function waitUp() {
  for (let i = 0; i < 50; i++) { try { await fetch(BASE + '/api/health'); return; } catch { await new Promise((r) => setTimeout(r, 200)); } }
  throw new Error('server did not start\n' + serverLog);
}

try {
  await waitUp();
  // ---- public + auth fallbacks
  check('health', (await call('GET', '/api/health')).status === 200);
  check('tenants', (await call('GET', '/api/tenants')).json.length === 1);
  check('bad tenant 404', (await call('POST', '/api/auth/login', { tenant: 'XXX', username: 'a', password: 'b' })).status === 404);
  check('wrong password 401', (await call('POST', '/api/auth/login', { tenant: 'MRV', username: 'admin', password: 'nope' })).status === 401);
  check('missing fields 400', (await call('POST', '/api/auth/login', { tenant: 'MRV' })).status === 400);
  check('no token 401', (await call('GET', '/api/dashboard')).status === 401);
  check('garbage token 401', (await call('GET', '/api/dashboard', null, 'abc.def.ghi')).status === 401);
  check('unknown api 404', (await call('GET', '/api/nope', null, await login('admin'))).status === 404);
  let rl = 0; for (let i = 0; i < 10; i++) rl = (await call('POST', '/api/auth/login', { tenant: 'MRV', username: 'nobody', password: 'x' })).status;
  check('login rate limit 429', rl === 429);

  // forgot / reset password
  const f = await call('POST', '/api/auth/forgot', { tenant: 'MRV', username: 'finance' });
  check('forgot returns demo otp', !!f.json.devOtp);
  check('reset wrong otp', (await call('POST', '/api/auth/reset', { tenant: 'MRV', username: 'finance', otp: '000000', newPassword: 'Newpass@123' })).status === 400);
  check('reset weak pw', (await call('POST', '/api/auth/reset', { tenant: 'MRV', username: 'finance', otp: f.json.devOtp, newPassword: 'weak' })).status === 400);
  check('reset ok', (await call('POST', '/api/auth/reset', { tenant: 'MRV', username: 'finance', otp: f.json.devOtp, newPassword: 'Newpass@123' })).status === 200);
  check('login new pw', !!(await login('finance', 'MRV', 'Newpass@123')));

  const admin = await login('admin');
  const principal = await login('vc');
  const examcell = await login('coe');
  const accounts = await login('finance', 'MRV', 'Newpass@123');
  const hod = await login('dean.mrtc');
  const fac = await login('fac.mrtc1');
  const warden = await login('warden');
  const tpo = await login('tpo');

  // ---- dashboards for every role
  for (const [n, t] of Object.entries({ admin, principal, examcell, accounts, hod, fac, warden, tpo })) {
    const r = await call('GET', '/api/dashboard', null, t);
    check(`dashboard ${n}`, r.status === 200 && r.json.kind === 'staff', JSON.stringify(r.json).slice(0, 120));
  }
  const students = (await call('GET', '/api/students', null, admin)).json;
  check('students list', students.length > 50);
  const s0 = students[0];
  const stTok = await login(s0.rollNo);
  const parentTok = await login(`p.${s0.rollNo}`);
  check('student dashboard', (await call('GET', '/api/dashboard', null, stTok)).json.kind === 'student');
  check('parent dashboard', (await call('GET', '/api/dashboard', null, parentTok)).json.kind === 'student');
  check('student cannot see other student', (await call('GET', `/api/students/${students[5].id}`, null, stTok)).status === 403);
  check('student cannot list faculty', (await call('GET', '/api/faculty', null, stTok)).status === 403);
  check('hod sees only own dept', (await call('GET', '/api/students', null, hod)).json.every((s) => s.section.includes('MRTC')));
  check('student profile', (await call('GET', `/api/students/${s0.id}`, null, stTok)).status === 200);

  // ---- 1. Student management
  const setup = (await call('GET', '/api/setup', null, admin)).json;
  const sec = setup.sections[0];
  check('dup roll rejected', (await call('POST', '/api/students', { rollNo: s0.rollNo, name: 'Test Person', sectionId: sec.id }, admin)).status === 400);
  const newSt = await call('POST', '/api/students', { rollNo: 'SOE25NEW01', name: 'New Student', gender: 'F', phone: '9876543210', sectionId: sec.id }, admin);
  check('create student', newSt.status === 200, JSON.stringify(newSt.json));
  check('faculty cannot create student', (await call('POST', '/api/students', { rollNo: 'X12345', name: 'abc def', sectionId: sec.id }, fac)).status === 403);
  const imp = await call('POST', '/api/students/import', { sectionId: sec.id, csv: 'rollNo,name,gender,phone\nSOE25IMP01,Imported One,M,9123456780\nSOE25IMP01,Dup Row,M,9123456781\nBAD,X,M,123' }, admin);
  check('import partial', imp.json.imported === 1 && imp.json.failed === 2, JSON.stringify(imp.json));
  check('certificate request', (await call('POST', `/api/students/${s0.id}/certificates`, { type: 'Bonafide Certificate' }, stTok)).status === 200);
  const adms = (await call('GET', '/api/admissions', null, admin)).json;
  check('admissions', adms.length > 0);
  const applied = adms.find((a) => a.status === 'applied');
  check('admission bad transition', (await call('PUT', `/api/admissions/${applied.id}`, { status: 'admitted' }, admin)).status === 400);
  const ver = await call('PUT', `/api/admissions/${applied.id}`, { status: 'verified', documents: { marksMemo: true, tc: true } }, admin);
  check('admission verify', ver.status === 200, JSON.stringify(ver.json));
  const asec = setup.sections.find((s) => s.programmeId === applied.programmeId);
  check('admission admit', (await call('PUT', `/api/admissions/${applied.id}`, { status: 'admitted', sectionId: asec.id, rollNo: 'SOE26ADM01' }, admin)).status === 200);

  // ---- 2. Academic management
  check('calendar', (await call('GET', '/api/academics/calendar', null, stTok)).json.length > 3);
  const cur = (await call('GET', '/api/academics/curriculum', null, fac)).json;
  check('curriculum', cur.length > 0 && cur[0].syllabus.length === 5);
  check('mark unit covered', (await call('PUT', `/api/academics/curriculum/${cur[0].id}/4`, { covered: true }, fac)).status === 200);
  check('regulation invalid', (await call('PUT', `/api/setup/regulations/${setup.regulations[0].id}`, { condonationMin: 90 }, admin)).status === 400);

  // ---- 3. Timetable
  const tt = (await call('GET', `/api/timetable?sectionId=${sec.id}`, null, admin)).json;
  check('timetable 36 slots', tt.length === 36);
  check('student timetable', (await call('GET', '/api/timetable', null, stTok)).json.length === 36);
  const facTT = (await call('GET', '/api/timetable', null, fac)).json;
  check('faculty timetable', facTT.length > 0);
  // force a clash: put a subject of faculty X into another section slot where X teaches
  const other = setup.sections[1];
  const x = (await call('GET', `/api/timetable?sectionId=${other.id}`, null, admin)).json.find((t) => t.subjectId);
  const subjInSec0SameFaculty = setup.subjects.find((s) => s.sectionId === sec.id && s.current && s.facultyId === x.facultyId);
  if (subjInSec0SameFaculty) check('timetable clash blocked', (await call('PUT', '/api/timetable', { sectionId: sec.id, day: x.day, period: x.period, subjectId: subjInSec0SameFaculty.id }, admin)).status === 400);

  // ---- 4. Attendance
  const missed = (await call('GET', '/api/attendance/missed', null, admin)).json;
  check('missed attendance exists', missed.length > 0, `${missed.length}`);
  const ms = missed[0];
  const sheet = await call('GET', `/api/attendance/sheet?sectionId=${ms.sectionId}&subjectId=${ms.subjectId}&date=${ms.date}&period=${ms.period}`, null, admin);
  check('attendance sheet', sheet.status === 200 && sheet.json.students.length > 0);
  const mark = await call('POST', '/api/attendance', { sectionId: ms.sectionId, subjectId: ms.subjectId, date: ms.date, period: ms.period, absentees: [sheet.json.students[0].id] }, admin);
  check('mark attendance', mark.status === 200 && mark.json.updated === false, JSON.stringify(mark.json));
  const remark = await call('POST', '/api/attendance', { sectionId: ms.sectionId, subjectId: ms.subjectId, date: ms.date, period: ms.period, absentees: [] }, admin);
  check('re-mark is upsert', remark.json.updated === true);
  check('future date blocked', (await call('POST', '/api/attendance', { sectionId: ms.sectionId, subjectId: ms.subjectId, date: '2099-01-02', period: 1, absentees: [] }, admin)).status === 400);
  const otherFacSub = setup.subjects.find((s) => s.current && !cur.some((c) => c.id === s.id));
  check('faculty cannot mark others', (await call('POST', '/api/attendance', { sectionId: otherFacSub.sectionId, subjectId: otherFacSub.id, date: ms.date, period: 1, absentees: [] }, fac)).status === 403);
  // QR flow
  const mySub = setup.subjects.find((s) => s.sectionId === s0.sectionId && s.current);
  const qr = await call('POST', '/api/attendance/qr', { sectionId: s0.sectionId, subjectId: mySub.id, period: 1 }, admin);
  check('qr open', !!qr.json.code);
  check('qr checkin', (await call('POST', '/api/attendance/qr/checkin', { code: qr.json.code }, stTok)).json.message === 'Checked in successfully');
  check('qr double checkin', (await call('POST', '/api/attendance/qr/checkin', { code: qr.json.code }, stTok)).json.message === 'Already checked in');
  check('qr bad code', (await call('POST', '/api/attendance/qr/checkin', { code: 'ZZZZZZ' }, stTok)).status === 400);
  check('attendance summary', (await call('GET', '/api/attendance/summary', null, hod)).json.length > 0);
  check('faculty self check-in', (await call('POST', '/api/faculty-attendance', { mode: 'QR' }, fac)).status === 200);
  check('faculty list', (await call('GET', '/api/faculty', null, principal)).json.length > 10);
  // LMS
  const lms = (await call('GET', '/api/lms/subjects', null, stTok)).json;
  const subj = (await call('GET', `/api/lms/subjects/${lms[0].id}`, null, stTok)).json;
  check('lms subject', subj.assignments.length > 0);
  const asg = subj.assignments.find((a) => !a.mine) || subj.assignments[0];
  const sb = await call('POST', `/api/lms/assignments/${asg.id}/submit`, { text: 'My answers', fileName: 'a.pdf' }, stTok);
  check('submit assignment', sb.status === 200 || sb.status === 400, JSON.stringify(sb.json));
  check('create assignment past due blocked', (await call('POST', '/api/lms/assignments', { subjectId: cur[0].id, title: 'x', dueDate: '2020-01-01', maxMarks: 10 }, fac)).status === 400);

  // ---- 5. Examinations
  const ex = (await call('GET', '/api/exams', null, examcell)).json;
  const pub = ex.find((e) => e.status === 'published');
  const curEx = ex.find((e) => e.status === 'scheduled');
  check('exams', pub && curEx);
  const elig = (await call('GET', `/api/exams/${curEx.id}/eligibility`, null, examcell)).json;
  check('eligibility list', elig.length > 50);
  if (process.env.DEBUG) console.log(elig.map((e) => e.attendance.pct + e.attendance.status[0]).join(' '));
  const needs = elig.find((e) => e.attendance.status === 'condonation');
  const detained = elig.find((e) => e.attendance.status === 'detained');
  check('has condonation + detained cases', needs && detained);
  check('condone ok', (await call('POST', `/api/exams/${curEx.id}/condone`, { studentId: needs.id }, examcell)).status === 200);
  check('condone detained blocked', (await call('POST', `/api/exams/${curEx.id}/condone`, { studentId: detained.id }, examcell)).status === 400);
  const ineligible = elig.find((e) => !e.eligible);
  const ineligTok = await login(ineligible.rollNo);
  check('hall ticket withheld 403', (await call('GET', `/api/exams/${curEx.id}/hallticket/${ineligible.id}`, null, ineligTok)).status === 403);
  const okSt = elig.find((e) => e.eligible);
  check('hall ticket ok', (await call('GET', `/api/exams/${curEx.id}/hallticket/${okSt.id}`, null, examcell)).status === 200);
  check('exam fees', (await call('GET', `/api/exams/${curEx.id}/fees`, null, accounts)).json.length > 0);
  const firstPaper = curEx.schedule.slice().sort((a, b) => a.date.localeCompare(b.date))[0];
  const seat = await call('POST', `/api/exams/${curEx.id}/seating`, { date: firstPaper.date, session: firstPaper.session }, examcell);
  check('seating', seat.status === 200 && seat.json.seated > 0, JSON.stringify(seat.json).slice(0, 200));
  const sch = curEx.schedule.filter((s) => s.section === curEx.schedule[0].section);
  check('schedule clash blocked', (await call('PUT', `/api/exams/${curEx.id}/schedule`, { subjectId: sch[1].subjectId, date: sch[0].date, session: sch[0].session }, examcell)).status === 400);

  // ---- 6. Evaluation
  const subId = curEx.subjectIds[0];
  check('marks entry closed before open', (await call('POST', `/api/exams/${curEx.id}/marks`, { subjectId: subId, rows: [] }, examcell)).status === 400);
  check('open marks entry', (await call('POST', `/api/exams/${curEx.id}/status`, { status: 'marks-entry' }, examcell)).status === 200);
  const mk = (await call('GET', `/api/exams/${curEx.id}/marks?subjectId=${subId}`, null, examcell)).json;
  const badRows = mk.rows.map((r, i) => ({ studentId: r.studentId, internal: i === 0 ? 55 : 30, external: 40 }));
  const badSave = await call('POST', `/api/exams/${curEx.id}/marks`, { subjectId: subId, rows: badRows }, examcell);
  check('marks validation rejects all', badSave.status === 400 && badSave.json.details.errors.length === 1);
  check('verify blocked when missing', (await call('POST', `/api/exams/${curEx.id}/verify`, { subjectId: subId }, examcell)).status === 400);
  const goodRows = mk.rows.map((r, i) => ({ studentId: r.studentId, internal: i === 1 ? 39 : 30, external: i === 1 ? 10 : 40, absent: i === 2 }));
  check('marks save', (await call('POST', `/api/exams/${curEx.id}/marks`, { subjectId: subId, rows: goodRows }, examcell)).status === 200);
  check('verify needs anomaly ack 409', (await call('POST', `/api/exams/${curEx.id}/verify`, { subjectId: subId }, examcell)).status === 409);
  check('verify ok', (await call('POST', `/api/exams/${curEx.id}/verify`, { subjectId: subId, acknowledgeAnomalies: true }, examcell)).status === 200);
  check('validation report', (await call('GET', `/api/exams/${curEx.id}/validation`, null, examcell)).json.length > 0);
  check('publish blocked until all verified', (await call('POST', `/api/exams/${curEx.id}/publish`, {}, examcell)).status === 400);

  // ---- 7. Results + supplementary
  const res = await call('GET', `/api/results/student/${s0.id}`, null, stTok);
  check('student results', res.status === 200 && res.json.exams.length > 0);
  check('exam results', (await call('GET', `/api/results/exam/${pub.id}`, null, examcell)).json.students.length > 0);
  const supp = await call('POST', `/api/exams/${pub.id}/supplementary`, {}, examcell);
  check('create supplementary', supp.status === 200, JSON.stringify(supp.json).slice(0, 200));
  check('supplementary only once', (await call('POST', `/api/exams/${pub.id}/supplementary`, {}, examcell)).status === 400);
  const withBacklog = students.find((s) => true && false);
  const allRes = await Promise.all(students.slice(0, 40).map(async (s) => ({ s, r: (await call('GET', `/api/results/student/${s.id}`, null, admin)).json })));
  const bl = allRes.find((x) => x.r.backlogs?.length);
  check('someone has backlog', !!bl);
  if (bl) {
    const blTok = await login(bl.s.rollNo);
    const reg = await call('POST', `/api/exams/${supp.json.id}/register`, {}, blTok);
    check('supp register', reg.status === 200, JSON.stringify(reg.json));
    check('supp hallticket blocked until paid', (await call('GET', `/api/exams/${supp.json.id}/hallticket/${bl.s.id}`, null, blTok)).status === 403);
    const p = await call('POST', '/api/fees/pay', { invoiceId: reg.json.invoiceId, amount: reg.json.fee, mode: 'UPI', idempotencyKey: 'k1' }, blTok);
    check('pay supp fee', p.status === 200);
    const p2 = await call('POST', '/api/fees/pay', { invoiceId: reg.json.invoiceId, amount: reg.json.fee, mode: 'UPI', idempotencyKey: 'k1' }, blTok);
    check('idempotent payment', p2.json.duplicate === true);
  }
  void withBacklog;

  // ---- 8. Finance
  const inv = (await call('GET', '/api/fees/invoices?status=due', null, accounts)).json;
  check('due invoices', inv.length > 0);
  const i0 = inv[0];
  check('overpay blocked', (await call('POST', '/api/fees/pay', { invoiceId: i0.id, amount: i0.balance + 1, mode: 'Cash' }, accounts)).status === 400);
  check('gateway failure path', (await call('POST', '/api/fees/pay', { invoiceId: i0.id, amount: 100, mode: 'UPI', simulateFailure: true }, accounts)).status === 400);
  const pay = await call('POST', '/api/fees/pay', { invoiceId: i0.id, amount: 100, mode: 'Cash' }, accounts);
  check('counter payment', pay.status === 200 && pay.json.receiptNo);
  check('receipt', (await call('GET', `/api/fees/receipts/${pay.json.id}`, null, accounts)).status === 200);
  const myInv = (await call('GET', '/api/fees/invoices', null, stTok)).json;
  check('student sees own invoices only', myInv.every((x) => x.studentId === s0.id));
  check('student cannot pay cash', myInv.find((x) => x.balance > 0) ? (await call('POST', '/api/fees/pay', { invoiceId: myInv.find((x) => x.balance > 0).id, amount: 1, mode: 'Cash' }, stTok)).status === 400 : true);
  check('fee summary', (await call('GET', '/api/fees/summary', null, accounts)).json.categories.length >= 3);
  const gen = await call('POST', '/api/fees/invoices/generate', { title: 'Library Fine', amount: 50, dueDate: '2027-01-10', sectionId: sec.id }, accounts);
  const gen2 = await call('POST', '/api/fees/invoices/generate', { title: 'Library Fine', amount: 50, dueDate: '2027-01-10', sectionId: sec.id }, accounts);
  check('bulk invoices dedupe', gen.json.created > 0 && gen2.json.created === 0);
  check('student cannot see fee summary', (await call('GET', '/api/fees/summary', null, stTok)).status === 403);

  // ---- Hostel / transport / placements
  const hostel = (await call('GET', '/api/hostel', null, warden)).json;
  const full = hostel.blocks.flatMap((b) => b.rooms.map((r) => ({ ...r, gender: b.gender }))).find((r) => r.occupants.length >= r.capacity);
  const free = students.find((s) => !s.hostel && !s.transport);
  if (full && free) check('room full blocked', (await call('POST', '/api/hostel/allocate', { studentId: free.id, roomId: full.id }, warden)).status === 400);
  const wrongGender = hostel.blocks.find((b) => b.gender !== free.gender).rooms.find((r) => r.occupants.length < r.capacity);
  check('gender block', (await call('POST', '/api/hostel/allocate', { studentId: free.id, roomId: wrongGender.id }, warden)).status === 400);
  const rightRoom = hostel.blocks.find((b) => b.gender === free.gender).rooms.find((r) => r.occupants.length < r.capacity);
  check('allocate room', (await call('POST', '/api/hostel/allocate', { studentId: free.id, roomId: rightRoom.id }, warden)).status === 200);
  const tr = (await call('GET', '/api/transport', null, admin)).json;
  const fullRoute = tr.routes.find((r) => r.riders >= r.capacity);
  const free2 = (await call('GET', '/api/students', null, admin)).json.find((s) => !s.hostel && !s.transport);
  check('full bus blocked', (await call('POST', '/api/transport/assign', { studentId: free2.id, routeId: fullRoute.id, stopId: fullRoute.stops[0].id }, admin)).status === 400);
  check('assign bus', (await call('POST', '/api/transport/assign', { studentId: free2.id, routeId: tr.routes[0].id, stopId: tr.routes[0].stops[0].id }, admin)).status === 200);
  check('student transport card', (await call('GET', '/api/transport', null, await login(free2.rollNo))).json.mine?.cardNo);
  const drives = (await call('GET', '/api/placements', null, tpo)).json;
  check('drives', drives.length > 0);
  const senior = students.find((s) => s.year === 3);
  const senTok = await login(senior.rollNo);
  const sd = (await call('GET', '/api/placements', null, senTok)).json;
  const eligibleDrive = sd.find((x) => x.eligibility.eligible && !x.application);
  const inelDrive = sd.find((x) => !x.eligibility.eligible);
  if (eligibleDrive) check('apply drive', (await call('POST', `/api/placements/${eligibleDrive.id}/apply`, {}, senTok)).status === 200);
  if (inelDrive) check('apply ineligible blocked', (await call('POST', `/api/placements/${inelDrive.id}/apply`, {}, senTok)).status === 400);
  check('year-2 not eligible', (await call('GET', '/api/placements', null, stTok)).json.every((x) => !x.eligibility.eligible));

  // ---- 9. Analytics + AI
  const rep = await call('GET', '/api/reports/overview', null, principal);
  check('analytics', rep.status === 200 && rep.json.departments.length > 8);
  check('hod analytics scoped', (await call('GET', '/api/reports/overview', null, hod)).json.departments.length === 1);
  const csv = await fetch(BASE + '/api/reports/export/attendance', { headers: { Authorization: `Bearer ${admin}` } });
  check('csv export', csv.headers.get('content-type').includes('csv'));
  const ai1 = await call('POST', '/api/ai/ask', { question: 'What is my attendance?' }, stTok);
  check('ask AI fallback', ai1.status === 200 && ai1.json.source === 'fallback' && ai1.json.answer.includes('%'));
  check('ask AI staff', (await call('POST', '/api/ai/ask', { question: 'fee dues?' }, accounts)).json.answer.includes('₹'));
  check('insights', (await call('GET', '/api/ai/insights', null, principal)).json.items.length > 0);
  check('question paper', (await call('POST', '/api/ai/question-paper', { subjectId: cur[0].id }, fac)).json.partA.length > 0);
  const notes = 'Data structures organise data for efficient access. An array stores elements in contiguous memory, allowing constant time indexing. A linked list stores nodes that point to the next node, which makes insertion cheap but indexing slow. A stack follows last in first out order and supports push and pop operations. A queue follows first in first out order and is used in breadth first search. Hash tables map keys to values using a hash function and give average constant time lookup. Binary search trees keep keys sorted so that search, insert and delete take logarithmic time when the tree is balanced. Graphs model relationships using vertices and edges, and can be traversed with breadth first search or depth first search.';
  const nb = await call('POST', '/api/ai/notebooks', { title: 'DS notes', text: notes }, stTok);
  check('notebook create', nb.status === 200);
  check('notebook too short', (await call('POST', '/api/ai/notebooks', { title: 'x', text: 'short' }, stTok)).status === 400);
  check('summary', (await call('POST', `/api/ai/notebooks/${nb.json.id}/summary`, {}, stTok)).json.summary.length > 0);
  check('quiz', (await call('POST', `/api/ai/notebooks/${nb.json.id}/quiz`, {}, stTok)).json.questions.length > 0);
  check('flashcards', (await call('POST', `/api/ai/notebooks/${nb.json.id}/flashcards`, {}, stTok)).json.cards.length > 0);
  check('doc chat', (await call('POST', `/api/ai/notebooks/${nb.json.id}/chat`, { question: 'What does a queue follow?' }, stTok)).json.answer.toLowerCase().includes('queue'));
  check('other student cannot read notebook', (await call('GET', `/api/ai/notebooks/${nb.json.id}`, null, senTok)).status === 404);
  const iv = await call('POST', '/api/ai/interview/start', { role: 'Software Engineer' }, stTok);
  const ans = await call('POST', `/api/ai/interview/${iv.json.id}/answer`, { answer: 'I am a CSE student who built a library management project in Java because I wanted to learn databases, and it reduced manual work by 40%.' }, stTok);
  check('mock interview', ans.json.feedback.score >= 1 && ans.json.next);
  const resume = await call('POST', '/api/ai/resume', { skills: 'Java, SQL, React', projects: 'Library management system', targetRole: 'SDE' }, stTok);
  check('resume', resume.json.summary?.length > 10);
  const ass = (await call('GET', '/api/ai/assessments', null, stTok)).json;
  check('assessment has no answers leaked', !JSON.stringify(ass).includes('"answer"'));
  check('assessment score', (await call('POST', '/api/ai/assessments/SQL', { answers: [1, 1, 1, 1, 1] }, stTok)).json.pct === 100);
  check('readiness', (await call('GET', '/api/ai/readiness', null, stTok)).status === 200);

  // ---- notices + admin + multi-tenant isolation
  check('post notice', (await call('POST', '/api/notices', { title: 'Test', body: 'Hello', audience: ['student'] }, admin)).status === 200);
  check('student cannot post notice', (await call('POST', '/api/notices', { title: 'x', body: 'y' }, stTok)).status === 403);
  check('system health', (await call('GET', '/api/admin/system', null, admin)).json.storage.mode === 'file');
  check('audit log', (await call('GET', '/api/admin/audit', null, admin)).json.length > 10);
  check('public overview', (await call('GET', '/api/public/overview')).json.totals.programmes > 100);
  check('public programmes', (await call('GET', '/api/public/programmes?unit=SMST')).json.length > 5);
  check('fee structure', (await call('GET', '/api/fees/structure', null, accounts)).json.some((p) => p.programme === 'MBBS' && p.tuition === 2150000));

  // ---- storage fallback: corrupt the file, restart, expect recovery from backup
  await new Promise((r) => setTimeout(r, 800));
  srv.kill('SIGTERM');
  await new Promise((r) => setTimeout(r, 800));
  fs.writeFileSync(path.join(dataDir, 'mrv.json'), '{ corrupted');
  const srv2 = spawn(process.execPath, ['server/index.js'], { env: { ...process.env, PORT: String(PORT), DATA_DIR: dataDir, JWT_SECRET: 'test-secret-test-secret-123' }, stdio: ['ignore', 'pipe', 'pipe'] });
  let log2 = ''; srv2.stdout.on('data', (b) => { log2 += b; });
  await waitUp();
  check('recovered from backup', /Recovered MRV from backup/.test(log2), log2);
  check('data intact after recovery', (await call('GET', '/api/students', null, await login('admin'))).json.length > 50);
  check('old token still valid with fixed secret', (await call('GET', '/api/auth/me', null, admin)).status === 200);
  srv2.kill('SIGTERM');
} catch (e) {
  fail++;
  failures.push('CRASH ' + e.stack);
} finally {
  srv.kill('SIGTERM');
  const errs = serverLog.split('\n').filter((l) => /\[api\]|\[fatal\]|\[unhandled\]/.test(l));
  console.log(`\n${pass} passed, ${fail} failed`);
  failures.forEach((f2) => console.log('  ✗', f2));
  if (errs.length) console.log('Server errors:\n' + serverLog.slice(0, 4000));
  setTimeout(() => process.exit(fail ? 1 : 0), 300);
}

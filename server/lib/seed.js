// Initial dataset for Qampus at Malla Reddy Vishwavidyapeeth (MRV).
// Institution structure, programmes, intakes and fees come from mrvv.edu.in and the
// official 2025-26 fee notification (see mrv-catalog.js). Person-level records
// (students, faculty, attendance, marks, payments) are starter records so every
// module can be used on day one; replace them with the MRV data import
// (Students > Import CSV) or clear them from System > Data.
import crypto from 'node:crypto';
import { UNIVERSITY, UNITS, PROGRAMMES, progByName } from './mrv-catalog.js';

export const DEFAULT_PASSWORD = 'Mrv@2026';
export const DEMO_PASSWORD = DEFAULT_PASSWORD; // backwards-compatible name used by routes

export const TENANT_CATALOG = [{ code: 'MRV', name: `${UNIVERSITY.name} ${UNIVERSITY.tagline}` }];

// Running classes this semester: unit, programme (exact catalog name), year, sem, roll prefix,
// previous-semester subjects (published results) and current subjects.
const CLASSES = [
  { unit: 'MRIMS', prog: 'MBBS', year: 2, sem: 3, label: 'II MBBS', pc: 'MBBS', prev: ['Human Anatomy', 'Physiology', 'Biochemistry', 'Foundation Course & AETCOM', 'Community Medicine (Phase I)'], cur: ['Pathology', 'Microbiology', 'Pharmacology', 'Forensic Medicine & Toxicology', 'Community Medicine'] },
  { unit: 'MRMCW', prog: 'MBBS', year: 1, sem: 1, label: 'I MBBS', pc: 'MBW', cur: ['Human Anatomy', 'Physiology', 'Biochemistry', 'Foundation Course & AETCOM', 'Community Medicine (Introduction)'] },
  { unit: 'MRIDS', prog: 'BDS', year: 2, sem: 3, label: 'II BDS', pc: 'BDS', prev: ['General Human Anatomy incl. Embryology & Histology', 'General Human Physiology & Biochemistry', 'Dental Anatomy, Embryology & Oral Histology', 'Dental Materials (Pre-clinical)', 'Professional Communication'], cur: ['General Pathology & Microbiology', 'General & Dental Pharmacology', 'Dental Materials', 'Pre-clinical Prosthodontics & Crown Bridge', 'Pre-clinical Conservative Dentistry'] },
  { unit: 'MRDCW', prog: 'BDS', year: 1, sem: 1, label: 'I BDS', pc: 'BDW', cur: ['General Human Anatomy incl. Embryology & Histology', 'General Human Physiology & Biochemistry', 'Dental Anatomy, Embryology & Oral Histology', 'Dental Materials (Pre-clinical)', 'Professional Communication'] },
  { unit: 'MRCON', prog: 'B.Sc. Nursing', year: 2, sem: 3, label: 'II Year', pc: 'BSN', prev: ['Applied Anatomy', 'Applied Physiology', 'Applied Sociology', 'Applied Psychology', 'Nursing Foundations I'], cur: ['Applied Microbiology & Infection Control', 'Pharmacology I', 'Pathology I', 'Adult Health (Medical-Surgical) Nursing I', 'Professionalism & Ethics'] },
  { unit: 'MRIPS', prog: 'B.Pharm', year: 3, sem: 5, label: 'III Year', pc: 'BPH', prev: ['Pharmaceutical Organic Chemistry III', 'Medicinal Chemistry I', 'Physical Pharmaceutics II', 'Pharmacology I', 'Pharmacognosy & Phytochemistry I'], cur: ['Medicinal Chemistry II', 'Industrial Pharmacy I', 'Pharmacology II', 'Pharmacognosy & Phytochemistry II', 'Pharmaceutical Jurisprudence'] },
  { unit: 'MRTC', prog: 'B.Tech. Computer Science and Engineering', year: 3, sem: 5, label: 'III Year', pc: 'CSE', prev: ['Design & Analysis of Algorithms', 'Operating Systems', 'Database Management Systems', 'Computer Organization', 'Discrete Mathematics'], cur: ['Computer Networks', 'Software Engineering', 'Machine Learning', 'Formal Languages & Automata Theory', 'Web Technologies'] },
  { unit: 'MRTC', prog: 'B.Tech. CSE (Artificial Intelligence and Machine Learning)', year: 2, sem: 3, label: 'II Year', pc: 'AIM', prev: ['Programming for Problem Solving', 'Engineering Physics', 'Mathematics II', 'Basic Electrical Engineering', 'English for Communication'], cur: ['Data Structures', 'Digital Logic Design', 'Python Programming', 'Probability & Statistics', 'Introduction to Artificial Intelligence'] },
  { unit: 'SMST', prog: 'B.Sc. Reproductive Sciences & Clinical Embryology', year: 2, sem: 3, label: 'II Year', pc: 'RSE', prev: ['Human Anatomy', 'Human Physiology', 'Biochemistry', 'Cell Biology', 'Communication Skills'], cur: ['Reproductive Biology', 'Human Genetics', 'Basics of Andrology', 'Laboratory Techniques in Embryology', 'Biostatistics'] },
  { unit: 'SMST', prog: 'M.Sc. Clinical Embryology & ART', year: 2, sem: 3, label: 'II Year', pc: 'CEA', prev: ['Gametogenesis & Fertilisation', 'Assisted Reproductive Technologies I', 'Cryobiology', 'Embryo Culture Systems', 'Research Methodology'], cur: ['Assisted Reproductive Technologies II', 'Preimplantation Genetic Testing', 'Quality Management in the IVF Laboratory', 'Clinical Embryology Practicum', 'Ethics & Law in ART'] },
  { unit: 'SAHST', prog: 'Bachelor of Physiotherapy (BPT)', year: 3, sem: 5, label: 'III Year', pc: 'BPT', prev: ['Exercise Therapy', 'Electrotherapy', 'Biomechanics & Kinesiology', 'Pathology & Microbiology', 'Pharmacology'], cur: ['Physiotherapy in Orthopaedics', 'Physiotherapy in Neurology', 'General Medicine', 'General Surgery', 'Community Physiotherapy'] },
  { unit: 'SAHST', prog: 'B.Sc. Cardio Perfusion Technology (Perfusionist)', year: 2, sem: 3, label: 'II Year', pc: 'CPT', prev: ['Human Anatomy', 'Human Physiology', 'Biochemistry', 'Basics of Computers', 'English'], cur: ['Applied Pathology', 'Applied Pharmacology', 'Perfusion Technology I', 'Cardiopulmonary Bypass Equipment', 'Medical Ethics'] },
  { unit: 'SDHST', prog: 'B.Sc. Digital Health', year: 2, sem: 3, label: 'II Year', pc: 'BDH', prev: ['Foundations of Healthcare', 'Programming in Python', 'Human Anatomy & Physiology', 'Statistics', 'Communication Skills'], cur: ['Health Informatics', 'Electronic Health Records', 'Database Systems', 'Telemedicine', 'Healthcare Data Analytics'] },
  { unit: 'SPHEHT', prog: 'Master of Public Health (MPH)', year: 1, sem: 1, label: 'I Year', pc: 'MPH', cur: ['Principles of Epidemiology', 'Biostatistics', 'Health Systems & Policy', 'Social & Behavioural Sciences', 'Environmental & Occupational Health'] },
  { unit: 'SEST', prog: 'M.Sc. Digital Forensic and Cyber Security', year: 2, sem: 3, label: 'II Year', pc: 'DFC', prev: ['Cyber Laws', 'Network Security', 'Computer Forensics I', 'Cryptography', 'Research Methodology'], cur: ['Mobile & Cloud Forensics', 'Malware Analysis', 'Incident Response', 'Ethical Hacking', 'Project Phase I'] },
  { unit: 'SPST', prog: 'B.Sc. Digital Pharmaceutical Management', year: 1, sem: 1, label: 'I Year', pc: 'DPM', cur: ['Fundamentals of the Pharmaceutical Industry', 'Human Anatomy & Physiology', 'Principles of Management', 'Digital Marketing Fundamentals', 'Computer Applications'] },
  { unit: 'SDST', prog: 'B.Sc. Dental Technology', year: 1, sem: 1, label: 'I Year', pc: 'BDT', cur: ['Dental Anatomy', 'Dental Materials I', 'General Anatomy & Physiology', 'Oral Histology', 'English Communication'] },
];

const FIRST_M = ['Aarav', 'Vihaan', 'Arjun', 'Sai', 'Rohit', 'Karthik', 'Rahul', 'Aditya', 'Nikhil', 'Varun', 'Harsha', 'Manoj', 'Pranav', 'Teja', 'Akhil', 'Srinivas', 'Ravi', 'Kiran', 'Abhinav', 'Yash'];
const FIRST_F = ['Ananya', 'Diya', 'Sneha', 'Priya', 'Keerthi', 'Divya', 'Meghana', 'Harika', 'Lavanya', 'Pooja', 'Sravani', 'Bhavya', 'Nithya', 'Swathi', 'Ishita', 'Tanvi', 'Aishwarya', 'Shreya', 'Sahithi', 'Manasa', 'Akshaya', 'Varshitha'];
const LAST = ['Reddy', 'Rao', 'Sharma', 'Naidu', 'Varma', 'Gupta', 'Kumar', 'Iyer', 'Patel', 'Chowdary', 'Goud', 'Yadav', 'Menon', 'Nair', 'Joshi', 'Desai'];
const DESIG = ['Dean / Principal', 'Professor', 'Associate Professor', 'Assistant Professor'];

function rng(seedStr) {
  let h = 1779033703 ^ seedStr.length;
  for (let i = 0; i < seedStr.length; i++) h = Math.imul(h ^ seedStr.charCodeAt(i), 3432918353);
  return () => {
    h = Math.imul(h ^ (h >>> 16), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    return ((h ^= h >>> 16) >>> 0) / 4294967296;
  };
}

export const ymd = (d) => new Date(d.getTime() + 5.5 * 3600 * 1000).toISOString().slice(0, 10);
const addDays = (d, n) => new Date(d.getTime() + n * 86400000);

// UGC CBCS 10-point grading
export const GRADES = [
  { min: 90, grade: 'O', points: 10 },
  { min: 80, grade: 'A+', points: 9 },
  { min: 70, grade: 'A', points: 8 },
  { min: 60, grade: 'B+', points: 7 },
  { min: 55, grade: 'B', points: 6 },
  { min: 50, grade: 'C', points: 5 },
  { min: 40, grade: 'P', points: 4 },
  { min: 0, grade: 'F', points: 0 },
];

export function seedTenant() {
  const r = rng('MRV-qampus-v1');
  const pick = (arr) => arr[Math.floor(r() * arr.length)];
  const int = (a, b) => a + Math.floor(r() * (b - a + 1));
  let n = 0;
  const id = (p) => `${p}${(++n).toString(36).padStart(4, '0')}`;
  const today = new Date();
  const ay = '2026-27';
  const salt = 'mrv-default';
  const hash = crypto.scryptSync(DEFAULT_PASSWORD, salt, 32).toString('hex');
  const users = [];
  const addUser = (username, name, role, extra = {}) => users.push({ id: id('u'), username, name, role, salt, hash, active: true, mustChangePassword: true, ...extra });

  const regulations = [
    { id: id('reg'), code: 'MRV-CBCS', name: 'MRV CBCS Regulations (UGC)', minAttendance: 75, condonationMin: 65, internalMax: 40, externalMax: 60, externalPassMin: 21, totalPassMin: 40, maxBacklogsForPromotion: 6, grades: GRADES },
    { id: id('reg'), code: 'NMC-CBME', name: 'Competency Based Medical / Dental Education', minAttendance: 75, condonationMin: 65, internalMax: 40, externalMax: 60, externalPassMin: 30, totalPassMin: 50, maxBacklogsForPromotion: 2, grades: GRADES },
  ];
  const regFor = (unit) => (['MRIMS', 'MRMCW', 'MRIDS', 'MRDCW'].includes(unit) ? regulations[1] : regulations[0]);

  addUser('admin', 'ERP Administrator (Registrar Office)', 'admin');
  addUser('vc', 'Office of the Vice-Chancellor', 'principal');
  addUser('coe', 'Controller of Examinations', 'examcell');
  addUser('finance', 'Finance Officer', 'accounts');
  addUser('warden', 'Chief Warden', 'warden');
  addUser('tpo', 'Training & Placement Officer', 'tpo');

  // Units = constituent colleges + Schools of Eminence
  const departments = UNITS.map((u) => ({ id: id('dep'), code: u.code, name: u.name, type: u.type, domain: u.domain, color: u.color, website: u.website, women: !!u.women, hodFacultyId: null }));
  const depOf = (code) => departments.find((d) => d.code === code);
  const programmes = PROGRAMMES.map((p) => ({ id: id('prg'), code: p.code, name: p.name, level: p.level, deptId: depOf(p.unit).id, regulationId: regFor(p.unit).id, durationYears: p.years, duration: p.duration || `${p.years} Year${p.years > 1 ? 's' : ''}`, intake: p.intake, nri: p.nri || null, annualFee: p.tuition, misc: p.misc, miscRule: p.miscRule, feeYears: p.feeYears || p.years }));
  const progOf = (unit, name) => { const c = progByName(unit, name); return programmes.find((p) => p.code === c.code); };

  // Faculty: units with running classes get 5 teachers, others a dean and one professor
  const faculty = [];
  const activeUnits = new Set(CLASSES.map((c) => c.unit));
  for (const d of departments) {
    const count = activeUnits.has(d.code) ? 5 : 2;
    for (let i = 0; i < count; i++) {
      const female = d.women || r() < 0.6;
      const f = { id: id('fac'), empId: `MRV${d.code}${String(i + 1).padStart(2, '0')}`, name: `${i < 2 ? 'Dr. ' : ''}${pick(female ? FIRST_F : FIRST_M)} ${pick(LAST)}`, deptId: d.id, designation: DESIG[Math.min(i, 3)], email: `${d.code.toLowerCase()}.f${i + 1}@mrvv.edu.in`, phone: `9${int(100000000, 999999999)}`, joined: `20${int(12, 24)}-0${int(1, 9)}-1${int(0, 9)}` };
      faculty.push(f);
      addUser(i === 0 ? `dean.${d.code.toLowerCase()}` : `fac.${d.code.toLowerCase()}${i}`, f.name, i === 0 ? 'hod' : 'faculty', { facultyId: f.id, deptId: d.id });
    }
    d.hodFacultyId = faculty.find((f) => f.deptId === d.id).id;
  }

  const sections = [], subjects = [], students = [], timetable = [], attendance = [];
  CLASSES.forEach((c, ci) => {
    const dep = depOf(c.unit);
    const prog = progOf(c.unit, c.prog);
    const sec = { id: id('sec'), programmeId: prog.id, deptId: dep.id, year: c.year, sem: c.sem, name: 'A', label: `${c.unit} · ${prog.name.replace('Bachelor of ', 'B. ').replace('Master of ', 'M. ')} · ${c.label}`, academicYear: ay };
    sections.push(sec);
    const deptFaculty = faculty.filter((f) => f.deptId === dep.id);
    const mk = (names, sem, current) => names.map((name, i) => {
      const s = { id: id('sub'), code: `${c.pc}${sem}${String(i + 1).padStart(2, '0')}`, name, credits: i < 3 ? 4 : 3, programmeId: prog.id, sectionId: sec.id, sem, facultyId: deptFaculty[(i + ci) % deptFaculty.length].id, current };
      subjects.push(s);
      return s;
    });
    const cur = mk(c.cur, c.sem, true);
    if (c.prev) mk(c.prev, c.sem - 1, false);
    sec.currentSubjectIds = cur.map((x) => x.id);

    const yy = String(27 - c.year).padStart(2, '0');
    for (let k = 1; k <= 12; k++) {
      const female = dep.women || r() < 0.75;
      const first = pick(female ? FIRST_F : FIRST_M), last = pick(LAST);
      let p = 0.8 + r() * 0.18;
      if (k === 3 || k === 9) p = 0.66 + r() * 0.06;
      if (k === 11) p = 0.55;
      const ability = k === 5 || k === 11 ? 0.35 : 0.45 + r() * 0.5;
      const roll = `MRV${yy}${c.pc}${String(k).padStart(3, '0')}`;
      const st = {
        id: id('stu'), rollNo: roll, name: `${first} ${last}`, gender: female ? 'F' : 'M',
        dob: `20${String(int(4, 7) - c.year + 2).padStart(2, '0')}-${String(int(1, 12)).padStart(2, '0')}-${String(int(1, 28)).padStart(2, '0')}`,
        sectionId: sec.id, programmeId: prog.id, deptId: dep.id, year: c.year, sem: c.sem,
        email: `${roll.toLowerCase()}@mrvv.edu.in`, phone: `9${int(100000000, 999999999)}`,
        parentName: `${pick(FIRST_M)} ${last}`, parentPhone: `9${int(100000000, 999999999)}`,
        address: `${int(1, 40)}-${int(1, 300)}, ${pick(['Kompally', 'Maisammaguda', 'Medchal', 'Kukatpally', 'Secunderabad', 'Bowenpally', 'Suchitra', 'Alwal', 'Miyapur', 'Uppal'])}, Hyderabad`,
        admissionYear: 2000 + Number(yy), admissionRoute: prog.level === 'PG' ? 'CUET – PG' : ['MBBS', 'BDS'].includes(prog.name) ? 'NEET – UG' : 'CUET – UG',
        quota: r() < 0.9 ? 'MQ' : 'NRI', category: pick(['OC', 'BC-A', 'BC-B', 'BC-D', 'SC', 'ST', 'EWS']), status: 'active', hostelRoomId: null, transport: null,
        documents: [{ name: 'SSC Memo', status: 'verified' }, { name: 'Intermediate / Qualifying Memo', status: 'verified' }, { name: 'Transfer Certificate', status: r() < 0.85 ? 'verified' : 'pending' }, { name: 'Aadhaar Copy', status: 'verified' }, { name: 'Bonafide Certificate', status: r() < 0.3 ? 'issued' : 'not-requested' }],
        _p: p, _ability: ability,
      };
      students.push(st);
      addUser(roll, st.name, 'student', { studentId: st.id });
      addUser(`p.${roll}`, `${st.parentName} (Parent of ${st.name})`, 'parent', { studentId: st.id });
    }
  });

  // Timetable without faculty clashes
  const busy = new Set();
  for (const sec of sections) {
    const subs = subjects.filter((s) => s.sectionId === sec.id && s.current);
    let rot = 0;
    for (let day = 1; day <= 6; day++) for (let period = 1; period <= 6; period++) {
      let placed = false;
      for (let t = 0; t < subs.length; t++) {
        const sub = subs[(rot + t) % subs.length];
        const key = `${sub.facultyId}-${day}-${period}`;
        if (!busy.has(key)) { busy.add(key); timetable.push({ id: id('tt'), sectionId: sec.id, day, period, subjectId: sub.id, facultyId: sub.facultyId }); rot = (rot + t + 1) % subs.length; placed = true; break; }
      }
      if (!placed) timetable.push({ id: id('tt'), sectionId: sec.id, day, period, subjectId: null, facultyId: null, note: 'Library / Clinical posting' });
    }
  }

  // Attendance, last 35 days; leave a few recent slots open for "Missed attendance"
  for (let back = 35; back >= 1; back--) {
    const date = addDays(today, -back);
    const dow = new Date(ymd(date) + 'T00:00:00').getDay();
    if (dow === 0) continue;
    for (const sec of sections) {
      const ss = students.filter((s) => s.sectionId === sec.id);
      for (const slot of timetable.filter((x) => x.sectionId === sec.id && x.day === dow && x.subjectId)) {
        if (back === 1 && slot.period >= 5) continue;
        if (back === 2 && slot.period === 3 && sec === sections[0]) continue;
        attendance.push({ id: id('att'), date: ymd(date), period: slot.period, sectionId: sec.id, subjectId: slot.subjectId, facultyId: slot.facultyId, absentees: ss.filter((s) => r() > s._p).map((s) => s.id), total: ss.length, markedBy: slot.facultyId, markedAt: ymd(date) + 'T1' + slot.period + ':00:00' });
      }
    }
  }

  // Previous semester results (published)
  const exams = [], marks = [];
  const prevSubs = subjects.filter((s) => !s.current);
  const ex0 = { id: id('exm'), name: 'Semester End Examinations — May 2026', type: 'regular', academicYear: '2025-26', subjectIds: prevSubs.map((s) => s.id), sectionIds: [...new Set(prevSubs.map((s) => s.sectionId))], status: 'published', publishedAt: '2026-07-02T10:00:00Z', schedule: prevSubs.map((s, i) => ({ subjectId: s.id, date: `2026-05-${String(11 + (i % 5) * 2).padStart(2, '0')}`, session: 'FN' })), feePerSubject: 0, subjectStatus: {} };
  exams.push(ex0);
  for (const sub of prevSubs) for (const st of students.filter((s) => s.sectionId === sub.sectionId)) {
    const a = Math.min(0.98, Math.max(0.2, st._ability + (r() - 0.5) * 0.3));
    marks.push({ id: id('mrk'), examId: ex0.id, subjectId: sub.id, studentId: st.id, internal: Math.round(Math.max(10, Math.min(40, 40 * (a + 0.1)))), external: Math.round(Math.max(5, Math.min(60, 60 * (a - 0.05 + (r() - 0.5) * 0.2)))), absent: false });
  }
  const curSubs = subjects.filter((s) => s.current);
  const examStart = addDays(today, 16);
  exams.push({ id: id('exm'), name: 'Semester End Examinations — Dec 2026', type: 'regular', academicYear: ay, subjectIds: curSubs.map((s) => s.id), sectionIds: sections.map((s) => s.id), status: 'scheduled', schedule: curSubs.map((s) => { const idx = subjects.filter((x) => x.sectionId === s.sectionId && x.current).indexOf(s); let dt = addDays(examStart, idx * 2); if (dt.getDay() === 0) dt = addDays(dt, 1); return { subjectId: s.id, date: ymd(dt), session: 'FN' }; }), feePerSubject: 0, subjectStatus: {} });

  // Fees from the official fee structure
  const invoices = [], payments = [];
  let receiptNo = 1000;
  const pay = (inv, amount, daysAgo, mode) => { payments.push({ id: id('pay'), invoiceId: inv.id, studentId: inv.studentId, amount, mode, ref: `TXN${int(10000000, 99999999)}`, date: ymd(addDays(today, -daysAgo)), receiptNo: `MRV/RCPT/${++receiptNo}` }); inv.paid += amount; };
  const mkInv = (st, title, items, due) => { const inv = { id: id('inv'), studentId: st.id, title, items, amount: items.reduce((a, b) => a + b.amount, 0), paid: 0, dueDate: due, createdAt: ymd(addDays(today, -120)) }; invoices.push(inv); return inv; };

  const hostelBlocks = [
    { id: id('blk'), name: 'Girls Hostel — Block A', gender: 'F', warden: 'Resident Warden (Girls)' },
    { id: id('blk'), name: 'Girls Hostel — Block B', gender: 'F', warden: 'Resident Warden (Girls)' },
    { id: id('blk'), name: 'Boys Hostel', gender: 'M', warden: 'Resident Warden (Boys)' },
  ];
  const HOSTEL_FEE = { triple: 90000, double: 115000 }; // configurable in Hostel settings
  const rooms = [];
  for (const b of hostelBlocks) for (const floor of [1, 2, 3]) for (let k = 1; k <= 6; k++) rooms.push({ id: id('rm'), blockId: b.id, number: `${floor}0${k}`, capacity: k === 6 ? 2 : 3, type: k === 6 ? 'Double · AC' : 'Triple · Non-AC', feePerYear: k === 6 ? HOSTEL_FEE.double : HOSTEL_FEE.triple, occupants: [] });

  const routes = [
    { id: id('rt'), code: 'R1', name: 'Kukatpally – MRV Campus', busNo: 'TS 08 UA 1101', driver: 'Route 1 driver', driverPhone: '9000000001', capacity: 45, fee: 30000, stops: [{ name: 'KPHB Colony', time: '07:20' }, { name: 'JNTU', time: '07:30' }, { name: 'Suchitra Circle', time: '07:55' }, { name: 'MRV Campus, Maisammaguda', time: '08:30' }] },
    { id: id('rt'), code: 'R2', name: 'Secunderabad – MRV Campus', busNo: 'TS 08 UA 1102', driver: 'Route 2 driver', driverPhone: '9000000002', capacity: 45, fee: 30000, stops: [{ name: 'Secunderabad Station', time: '07:15' }, { name: 'Bowenpally', time: '07:35' }, { name: 'Kompally', time: '08:00' }, { name: 'MRV Campus, Maisammaguda', time: '08:30' }] },
    { id: id('rt'), code: 'R3', name: 'Uppal – MRV Campus', busNo: 'TS 08 UA 1103', driver: 'Route 3 driver', driverPhone: '9000000003', capacity: 40, fee: 32000, stops: [{ name: 'Uppal X Roads', time: '07:00' }, { name: 'Tarnaka', time: '07:15' }, { name: 'Alwal', time: '07:50' }, { name: 'MRV Campus, Maisammaguda', time: '08:30' }] },
    { id: id('rt'), code: 'R4', name: 'Medchal – MRV Campus', busNo: 'TS 08 UA 1104', driver: 'Route 4 driver', driverPhone: '9000000004', capacity: 3, fee: 22000, stops: [{ name: 'Medchal', time: '07:50' }, { name: 'Gundlapochampally', time: '08:05' }, { name: 'MRV Campus, Maisammaguda', time: '08:25' }] },
  ];
  routes.forEach((rt) => rt.stops.forEach((s, i) => { s.id = `${rt.code}-S${i + 1}`; }));
  let cardSeq = 5000;

  students.forEach((st, i) => {
    const prog = programmes.find((p) => p.id === st.programmeId);
    const tuition = st.quota === 'NRI' && prog.nri ? prog.nri.tuition : prog.annualFee;
    const items = [];
    if (tuition) items.push({ name: 'Tuition Fee', amount: tuition });
    if (prog.misc && (prog.miscRule === 'yearly' || st.year === 1)) items.push({ name: prog.miscRule === 'yearly' ? 'Miscellaneous Fee' : 'Miscellaneous Fee (1st year, one time)', amount: prog.misc });
    if (!items.length) items.push({ name: 'Tuition Fee (as notified)', amount: 100000 });
    const inv = mkInv(st, `Programme Fee ${ay} — Year ${st.year}`, items, '2026-08-31');
    const roll = r();
    if (roll < 0.88) pay(inv, inv.amount, int(60, 110), pick(['UPI', 'Net Banking', 'Card', 'DD']));
    else if (roll < 0.95) pay(inv, Math.round(inv.amount / 2), int(60, 110), 'Net Banking');
    const examInv = mkInv(st, 'Semester End Examination Fee — Dec 2026', [{ name: 'Examination Fee', amount: 2000 }], ymd(addDays(today, 7)));
    if (r() < 0.86) pay(examInv, examInv.amount, int(1, 10), 'UPI');
    if (i % 3 === 0) {
      const blk = hostelBlocks.find((b) => b.gender === st.gender && rooms.some((rm) => rm.blockId === b.id && rm.occupants.length < rm.capacity && rm.type.startsWith('Triple')));
      const room = blk && rooms.find((rm) => rm.blockId === blk.id && rm.occupants.length < rm.capacity && rm.type.startsWith('Triple'));
      if (room) {
        room.occupants.push(st.id); st.hostelRoomId = room.id;
        const h = mkInv(st, `Hostel & Mess Fee ${ay}`, [{ name: 'Room Rent', amount: room.feePerYear - 50000 }, { name: 'Mess Charges', amount: 50000 }], '2026-07-31');
        if (r() < 0.92) pay(h, h.amount, int(100, 140), 'Net Banking');
      }
    } else if (i % 3 === 1) {
      const rt = routes[Math.floor(i / 3) % 3];
      st.transport = { routeId: rt.id, stopId: rt.stops[int(0, rt.stops.length - 2)].id, cardNo: `MRV-TC-${++cardSeq}`, validTill: '2027-05-31', status: 'active' };
      const t = mkInv(st, `Transport Fee ${ay}`, [{ name: `Bus Fee (${rt.code})`, amount: rt.fee }], '2026-07-31');
      if (r() < 0.9) pay(t, t.amount, int(90, 130), 'UPI');
    }
  });
  const r4 = routes[3];
  students.filter((s) => !s.transport && !s.hostelRoomId).slice(0, r4.capacity).forEach((st) => { st.transport = { routeId: r4.id, stopId: r4.stops[0].id, cardNo: `MRV-TC-${++cardSeq}`, validTill: '2027-05-31', status: 'active' }; });

  // LMS
  const content = [], assignments = [], submissions = [];
  for (const sub of curSubs) {
    content.push({ id: id('cnt'), subjectId: sub.id, title: `Unit 1 — ${sub.name}: lecture notes`, type: 'notes', url: '', body: 'Lecture notes and reading list for Unit 1.', createdAt: ymd(addDays(today, -40)), facultyId: sub.facultyId });
    content.push({ id: id('cnt'), subjectId: sub.id, title: 'Unit 2 — lecture recording', type: 'video', url: '', body: 'Recorded lecture available in the LMS library.', createdAt: ymd(addDays(today, -20)), facultyId: sub.facultyId });
    const a = { id: id('asg'), subjectId: sub.id, title: `Assignment 1 — ${sub.name}`, description: 'Answer all questions from Units 1 and 2. Cite references where applicable.', dueDate: ymd(addDays(today, sub.code.endsWith('1') ? -3 : 5)), maxMarks: 10, createdAt: ymd(addDays(today, -15)), facultyId: sub.facultyId };
    assignments.push(a);
    for (const st of students.filter((s) => s.sectionId === sub.sectionId)) if (r() < 0.45) submissions.push({ id: id('smb'), assignmentId: a.id, studentId: st.id, text: 'Submitted answers attached.', fileName: `${st.rollNo}_${sub.code}.pdf`, submittedAt: ymd(addDays(today, -int(1, 10))) + 'T18:20:00', marks: r() < 0.5 ? int(5, 10) : null, late: false });
  }

  // Industry partners named on mrvv.edu.in ("Our Collaborators") — internships & recruitment
  const pid = (u, name) => progOf(u, name).id;
  const placementDrives = [
    { id: id('drv'), company: 'Clinosol', role: 'Clinical Research Intern', ctcLpa: null, date: ymd(addDays(today, 10)), minCgpa: 6.0, maxBacklogs: 0, years: [2, 3], programmeIds: [pid('SMST', 'M.Sc. Clinical Embryology & ART'), pid('MRIPS', 'B.Pharm'), pid('SAHST', 'Bachelor of Physiotherapy (BPT)')], status: 'open', description: 'Industry partner (MRV collaborator). Stipend as notified by the partner.' },
    { id: id('drv'), company: 'Bell Pharma', role: 'Pharma Trainee', ctcLpa: null, date: ymd(addDays(today, 18)), minCgpa: 6.5, maxBacklogs: 0, years: [3], programmeIds: [pid('MRIPS', 'B.Pharm')], status: 'open', description: 'Industry partner (MRV collaborator).' },
    { id: id('drv'), company: 'Sura Labs', role: 'Software Intern', ctcLpa: null, date: ymd(addDays(today, 14)), minCgpa: 6.0, maxBacklogs: 1, years: [2, 3], programmeIds: [pid('MRTC', 'B.Tech. Computer Science and Engineering'), pid('MRTC', 'B.Tech. CSE (Artificial Intelligence and Machine Learning)'), pid('SEST', 'M.Sc. Digital Forensic and Cyber Security')], status: 'open', description: 'Industry partner (MRV collaborator).' },
    { id: id('drv'), company: 'Startoon Labs', role: 'Health-tech Intern', ctcLpa: null, date: ymd(addDays(today, 21)), minCgpa: 6.5, maxBacklogs: 0, years: [2, 3], programmeIds: [pid('SDHST', 'B.Sc. Digital Health'), pid('SAHST', 'Bachelor of Physiotherapy (BPT)')], status: 'open', description: 'Industry partner (MRV collaborator).' },
    { id: id('drv'), company: 'Medcubator', role: 'Innovation Fellow', ctcLpa: null, date: ymd(addDays(today, -20)), minCgpa: 6.0, maxBacklogs: 2, years: [2, 3], programmeIds: programmes.map((p) => p.id), status: 'closed', description: 'Completed.' },
  ];
  const applications = [];
  students.filter((s) => s.year >= 3).slice(0, 6).forEach((st, i) => applications.push({ id: id('app'), driveId: placementDrives[4].id, studentId: st.id, status: ['selected', 'rejected', 'selected', 'shortlisted', 'rejected', 'selected'][i], appliedAt: ymd(addDays(today, -30)) }));

  const notices = [
    { id: id('ntc'), title: 'UG / PG and Ph.D. / Fellowship admissions 2026-27 are open', body: `Applications are accepted on the MRV admissions portal: ${UNIVERSITY.admissionsUG}`, audience: ['all'], createdBy: 'Directorate of Admissions', createdAt: ymd(addDays(today, -6)), pinned: true },
    { id: id('ntc'), title: 'Semester End Examinations — December 2026 timetable', body: 'The timetable is published under Examinations. Students below 75% attendance must apply for condonation before hall tickets are released.', audience: ['all'], createdBy: 'Controller of Examinations', createdAt: ymd(addDays(today, -2)) },
    { id: id('ntc'), title: 'Examination fee last date', body: `Last date to pay the examination fee without fine is ${ymd(addDays(today, 7))}. Hall tickets are withheld for unpaid students.`, audience: ['student', 'parent'], createdBy: 'Finance Office', createdAt: ymd(addDays(today, -4)) },
    { id: id('ntc'), title: 'Faculty: complete pending attendance entries', body: 'Clear all entries in Attendance → Missed attendance by Friday 5 PM.', audience: ['faculty', 'hod'], createdBy: 'Office of the Vice-Chancellor', createdAt: ymd(addDays(today, -1)) },
  ];

  const admissions = [];
  const admProgs = [pid('SMST', 'B.Sc. Reproductive Sciences & Clinical Embryology'), pid('SAHST', 'Bachelor of Physiotherapy (BPT)'), pid('SDHST', 'B.Sc. Digital Health'), pid('SPHEHT', 'Master of Public Health (MPH)'), pid('MRTC', 'B.Tech. CSE (Artificial Intelligence and Machine Learning)'), pid('MRIPS', 'B.Pharm')];
  const stages = ['applied', 'applied', 'verified', 'verified', 'admitted', 'rejected', 'applied'];
  admProgs.forEach((p, pi) => { for (let k = 0; k < 4; k++) { const female = r() < 0.75; const prog = programmes.find((x) => x.id === p); admissions.push({ id: id('adm'), applicationNo: `MRV/ADM/2026/${String(pi * 10 + k + 1).padStart(4, '0')}`, name: `${pick(female ? FIRST_F : FIRST_M)} ${pick(LAST)}`, gender: female ? 'F' : 'M', programmeId: p, phone: `9${int(100000000, 999999999)}`, email: `applicant${pi}${k}@mail.com`, qualifyingExam: prog.level === 'PG' ? 'CUET – PG' : 'CUET – UG', rank: int(1500, 45000), interPct: int(62, 97), status: stages[(pi + k) % stages.length], appliedAt: ymd(addDays(today, -int(5, 40))), documents: { marksMemo: r() < 0.8, tc: r() < 0.7, photo: true } }); } });

  const facultyAttendance = [];
  for (let back = 10; back >= 1; back--) {
    const dt = addDays(today, -back);
    if (new Date(ymd(dt) + 'T00:00:00').getDay() === 0) continue;
    for (const f of faculty) { const x = r(); facultyAttendance.push({ id: id('fa'), facultyId: f.id, date: ymd(dt), status: x < 0.9 ? 'present' : x < 0.96 ? 'leave' : 'absent', inTime: x < 0.9 ? `0${8 + (r() < 0.8 ? 0 : 1)}:${String(int(10, 59)).padStart(2, '0')}` : null, mode: pick(['QR', 'Biometric', 'Web']) }); }
  }
  subjects.forEach((s) => { s.syllabus = [1, 2, 3, 4, 5].map((u) => ({ unit: u, title: `Unit ${u}: ${['Fundamentals', 'Core Concepts', 'Techniques & Methods', 'Clinical / Practical Applications', 'Advanced Topics'][u - 1]} of ${s.name}`, hours: int(8, 12), covered: s.current ? u <= 2 + (r() < 0.5 ? 1 : 0) : true })); });

  const academicCalendar = [
    { id: id('cal'), title: 'Commencement of odd semester classes', date: '2026-08-04', type: 'academic' },
    { id: id('cal'), title: 'Internal assessment I', date: '2026-09-22', type: 'exam' },
    { id: id('cal'), title: 'Dasara holidays', date: '2026-10-19', endDate: '2026-10-24', type: 'holiday' },
    { id: id('cal'), title: 'Internal assessment II', date: '2026-11-17', type: 'exam' },
    { id: id('cal'), title: 'Last instruction day', date: ymd(addDays(today, 9)), type: 'academic' },
    { id: id('cal'), title: 'Semester End Examinations begin', date: ymd(addDays(today, 16)), type: 'exam' },
    { id: id('cal'), title: 'Even semester begins', date: '2027-01-18', type: 'academic' },
  ];
  const examHalls = [
    { id: id('hall'), name: 'AB-101', block: 'Academic Block', rows: 8, cols: 6 },
    { id: id('hall'), name: 'AB-102', block: 'Academic Block', rows: 8, cols: 6 },
    { id: id('hall'), name: 'AB-201', block: 'Academic Block', rows: 8, cols: 6 },
    { id: id('hall'), name: 'Exam Hall 1', block: 'Examination Block', rows: 10, cols: 8 },
  ];

  students.forEach((s) => { delete s._p; delete s._ability; });

  return {
    schemaVersion: 2,
    tenant: { code: 'MRV', name: `${UNIVERSITY.name} ${UNIVERSITY.tagline}`, shortName: 'MRV', tagline: UNIVERSITY.tagline, city: UNIVERSITY.city, academicYear: ay, semesterType: 'Odd', product: 'Qampus' },
    regulations, departments, programmes, sections, subjects, faculty, students, users,
    timetable, attendance, condonations: [],
    content, assignments, submissions,
    exams, marks, suppRegistrations: [],
    invoices, payments, hostelBlocks, rooms, routes, placementDrives, applications, notices,
    admissions, facultyAttendance, academicCalendar, examHalls, seating: [], qrSessions: [],
    examRegistrations: [], aiNotebooks: [], interviews: [], resumes: [],
    passwordResets: [],
    audit: [{ at: new Date().toISOString(), user: 'system', action: 'Qampus initialised for Malla Reddy Vishwavidyapeeth' }],
  };
}

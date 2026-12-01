// Realistic, deterministic demo data for a college running on the ERP.
// Mirrors a typical Indian college structure: departments -> programmes -> regulations
// -> sections -> subjects -> timetable, plus attendance, exams, fees, hostel,
// transport and placements.
import crypto from 'node:crypto';

export const DEMO_PASSWORD = 'Demo@123';

export const TENANT_CATALOG = [
  {
    code: 'SOE',
    name: 'Aaranya University — School of Engineering',
    shortName: 'Aaranya SOE',
    city: 'Hyderabad',
    depts: [
      { code: 'CSE', name: 'Computer Science & Engineering', prog: 'B.Tech CSE', fee: 95000, sections: [{ year: 2, sem: 3, name: 'A' }, { year: 3, sem: 5, name: 'A' }] },
      { code: 'ECE', name: 'Electronics & Communication Engineering', prog: 'B.Tech ECE', fee: 85000, sections: [{ year: 2, sem: 3, name: 'A' }] },
      { code: 'ME', name: 'Mechanical Engineering', prog: 'B.Tech Mechanical', fee: 80000, sections: [{ year: 2, sem: 3, name: 'A' }] },
    ],
    perSection: 16,
    regulation: 'R22',
  },
  {
    code: 'SOM',
    name: 'Aaranya University — School of Management',
    shortName: 'Aaranya SOM',
    city: 'Hyderabad',
    depts: [{ code: 'MBA', name: 'Business Administration', prog: 'MBA', fee: 120000, sections: [{ year: 1, sem: 1, name: 'A' }, { year: 2, sem: 3, name: 'A' }] }],
    perSection: 12,
    regulation: 'R24',
  },
];

const SUBJECTS = {
  CSE: {
    2: ['Programming for Problem Solving', 'Engineering Physics', 'Mathematics II', 'Basic Electrical Engineering', 'English Communication'],
    3: ['Data Structures', 'Discrete Mathematics', 'Digital Logic Design', 'Object Oriented Programming', 'Computer Organization'],
    4: ['Design & Analysis of Algorithms', 'Theory of Computation', 'Probability & Statistics', 'Java Programming', 'Microprocessors'],
    5: ['Operating Systems', 'Database Management Systems', 'Computer Networks', 'Software Engineering', 'Machine Learning'],
  },
  ECE: {
    2: ['Programming for Problem Solving', 'Engineering Chemistry', 'Mathematics II', 'Basic Electrical Engineering', 'English Communication'],
    3: ['Electronic Devices & Circuits', 'Network Analysis', 'Signals & Systems', 'Digital Electronics', 'Mathematics III'],
  },
  ME: {
    2: ['Engineering Drawing', 'Engineering Physics', 'Mathematics II', 'Basic Electrical Engineering', 'Workshop Practice'],
    3: ['Thermodynamics', 'Mechanics of Solids', 'Fluid Mechanics', 'Material Science', 'Mathematics III'],
  },
  MBA: {
    1: ['Managerial Economics', 'Accounting for Managers', 'Organizational Behaviour', 'Marketing Management', 'Business Statistics'],
    2: ['Financial Management', 'Human Resource Management', 'Operations Management', 'Business Research Methods', 'Business Analytics'],
    3: ['Strategic Management', 'Digital Marketing', 'Investment Analysis', 'Supply Chain Management', 'Entrepreneurship'],
  },
};

const FIRST_M = ['Aarav', 'Vihaan', 'Arjun', 'Sai', 'Rohit', 'Karthik', 'Rahul', 'Aditya', 'Nikhil', 'Varun', 'Harsha', 'Manoj', 'Pranav', 'Teja', 'Akhil', 'Srinivas', 'Ravi', 'Kiran', 'Abhinav', 'Yash'];
const FIRST_F = ['Ananya', 'Diya', 'Sneha', 'Priya', 'Keerthi', 'Divya', 'Meghana', 'Harika', 'Lavanya', 'Pooja', 'Sravani', 'Bhavya', 'Nithya', 'Swathi', 'Ishita', 'Tanvi', 'Aishwarya', 'Shreya'];
const LAST = ['Reddy', 'Rao', 'Sharma', 'Naidu', 'Varma', 'Gupta', 'Kumar', 'Iyer', 'Patel', 'Chowdary', 'Goud', 'Yadav', 'Menon', 'Nair', 'Joshi', 'Desai'];
const DESIG = ['Professor', 'Associate Professor', 'Assistant Professor', 'Assistant Professor', 'Assistant Professor'];

// Deterministic PRNG so every reset produces the same demo
function rng(seedStr) {
  let h = 1779033703 ^ seedStr.length;
  for (let i = 0; i < seedStr.length; i++) h = Math.imul(h ^ seedStr.charCodeAt(i), 3432918353);
  return () => {
    h = Math.imul(h ^ (h >>> 16), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    return ((h ^= h >>> 16) >>> 0) / 4294967296;
  };
}

export const ymd = (d) => {
  const z = new Date(d.getTime() + 5.5 * 3600 * 1000); // IST date
  return z.toISOString().slice(0, 10);
};
const addDays = (d, n) => new Date(d.getTime() + n * 86400000);

export const GRADES = [
  { min: 90, grade: 'O', points: 10 },
  { min: 80, grade: 'A+', points: 9 },
  { min: 70, grade: 'A', points: 8 },
  { min: 60, grade: 'B+', points: 7 },
  { min: 50, grade: 'B', points: 6 },
  { min: 40, grade: 'C', points: 5 },
  { min: 0, grade: 'F', points: 0 },
];

export function seedTenant(t) {
  const r = rng(t.code + '-v1');
  const pick = (arr) => arr[Math.floor(r() * arr.length)];
  const int = (a, b) => a + Math.floor(r() * (b - a + 1));
  let n = 0;
  const id = (p) => `${p}${(++n).toString(36).padStart(4, '0')}`;
  const today = new Date();
  const ay = '2026-27';

  const demo = crypto.scryptSync(DEMO_PASSWORD, 'demo-salt-' + t.code, 32).toString('hex');
  const users = [];
  const addUser = (username, name, role, extra = {}) =>
    users.push({ id: id('u'), username, name, role, salt: 'demo-salt-' + t.code, hash: demo, active: true, ...extra });

  const regulation = {
    id: id('reg'),
    code: t.regulation,
    name: `${t.regulation} Regulation (Autonomous)`,
    minAttendance: 75,
    condonationMin: 65,
    internalMax: 40,
    externalMax: 60,
    externalPassMin: 21,
    totalPassMin: 40,
    maxBacklogsForPromotion: 6,
    grades: GRADES,
  };

  const departments = [], programmes = [], sections = [], subjects = [], faculty = [], students = [];
  const timetable = [], attendance = [];

  addUser('admin', 'Dr. Suresh Chandra (Administrator)', 'admin');
  addUser('principal', 'Prof. N. Venkata Rao (Principal / Dean)', 'principal');
  addUser('examcell', 'K. Ramesh (Controller of Examinations)', 'examcell');
  addUser('accounts', 'V. Lakshmi (Accounts Officer)', 'accounts');
  addUser('warden', 'M. Prakash (Chief Warden)', 'warden');
  addUser('tpo', 'S. Anitha (Training & Placement Officer)', 'tpo');

  for (const d of t.depts) {
    const dept = { id: id('dep'), code: d.code, name: d.name, hodFacultyId: null };
    departments.push(dept);
    const prog = { id: id('prg'), code: `${d.code}`, name: d.prog, deptId: dept.id, regulationId: regulation.id, durationYears: d.code === 'MBA' ? 2 : 4, annualFee: d.fee };
    programmes.push(prog);

    // Faculty
    const deptFaculty = [];
    for (let i = 0; i < 5; i++) {
      const female = r() < 0.4;
      const f = {
        id: id('fac'),
        empId: `${t.code}${d.code}F${String(i + 1).padStart(2, '0')}`,
        name: `${i === 0 ? 'Dr. ' : ''}${pick(female ? FIRST_F : FIRST_M)} ${pick(LAST)}`,
        deptId: dept.id,
        designation: DESIG[i],
        email: `${d.code.toLowerCase()}.f${i + 1}@${t.code.toLowerCase()}.aaranya.edu.in`,
        phone: `9${int(100000000, 999999999)}`,
        joined: `20${int(10, 23)}-0${int(1, 9)}-1${int(0, 9)}`,
      };
      faculty.push(f);
      deptFaculty.push(f);
      const uname = i === 0 ? `hod.${d.code.toLowerCase()}` : `fac.${d.code.toLowerCase()}${i}`;
      addUser(uname, f.name, i === 0 ? 'hod' : 'faculty', { facultyId: f.id, deptId: dept.id });
    }
    dept.hodFacultyId = deptFaculty[0].id;

    d.sections.forEach((s, si) => {
      const sec = { id: id('sec'), programmeId: prog.id, deptId: dept.id, year: s.year, sem: s.sem, name: s.name, label: `${d.prog} ${['', 'I', 'II', 'III', 'IV'][s.year]} Yr · Sem ${s.sem} · ${s.name}`, academicYear: ay };
      sections.push(sec);
      // current + previous semester subjects
      const mk = (sem, current) =>
        (SUBJECTS[d.code][sem] || []).map((name, i) => {
          const sub = {
            id: id('sub'),
            code: `${d.code}${sem}${String(i + 1).padStart(2, '0')}`,
            name,
            credits: i < 3 ? 4 : 3,
            programmeId: prog.id,
            sectionId: sec.id,
            sem,
            facultyId: deptFaculty[(i + si * 2) % 5].id,
            current,
          };
          subjects.push(sub);
          return sub;
        });
      const cur = mk(s.sem, true);
      if (s.sem > 1) mk(s.sem - 1, false);
      sec.currentSubjectIds = cur.map((x) => x.id);

      // Students
      const admYY = String(27 - s.year).padStart(2, '0');
      for (let k = 1; k <= t.perSection; k++) {
        const female = r() < 0.45;
        const first = pick(female ? FIRST_F : FIRST_M);
        const last = pick(LAST);
        // attendance propensity: a few deliberately short of 75% and one below 65%
        let p = 0.8 + r() * 0.18;
        if (k === 3 || k === 9) p = 0.66 + r() * 0.06;
        if (k === 12) p = 0.52;
        // academic ability for marks generation
        const ability = k === 5 || k === 12 ? 0.35 : 0.45 + r() * 0.5;
        const roll = `${t.code}${admYY}${d.code.slice(0, 2)}${si + 1}${String(k).padStart(2, '0')}`;
        const st = {
          id: id('stu'),
          rollNo: roll,
          name: `${first} ${last}`,
          gender: female ? 'F' : 'M',
          dob: `20${int(4, 7) - s.year + 2}-${String(int(1, 12)).padStart(2, '0')}-${String(int(1, 28)).padStart(2, '0')}`,
          sectionId: sec.id,
          programmeId: prog.id,
          deptId: dept.id,
          year: s.year,
          sem: s.sem,
          email: `${roll.toLowerCase()}@student.aaranya.edu.in`,
          phone: `9${int(100000000, 999999999)}`,
          parentName: `${pick(FIRST_M)} ${last}`,
          parentPhone: `9${int(100000000, 999999999)}`,
          address: `${int(1, 40)}-${int(1, 300)}, ${pick(['Kukatpally', 'Miyapur', 'Uppal', 'LB Nagar', 'Secunderabad', 'Kompally', 'Medchal', 'Dilsukhnagar'])}, Hyderabad`,
          admissionYear: 2000 + Number(admYY),
          category: pick(['OC', 'BC-A', 'BC-B', 'BC-D', 'SC', 'ST', 'EWS']),
          status: 'active',
          hostelRoomId: null,
          transport: null,
          documents: [
            { name: 'SSC Memo', status: 'verified' },
            { name: 'Intermediate Memo', status: 'verified' },
            { name: 'Transfer Certificate', status: r() < 0.85 ? 'verified' : 'pending' },
            { name: 'Aadhaar Copy', status: 'verified' },
            { name: 'Bonafide Certificate', status: r() < 0.3 ? 'issued' : 'not-requested' },
          ],
          _p: p,
          _ability: ability,
        };
        students.push(st);
        addUser(roll, st.name, 'student', { studentId: st.id });
        addUser(`p.${roll}`, `${st.parentName} (Parent of ${st.name})`, 'parent', { studentId: st.id });
      }
    });
  }

  // Timetable: Mon-Sat x 6 periods, avoid faculty clashes greedily
  const busy = new Set();
  for (const sec of sections) {
    const subs = subjects.filter((s) => s.sectionId === sec.id && s.current);
    let rot = 0;
    for (let day = 1; day <= 6; day++) {
      for (let period = 1; period <= 6; period++) {
        let placed = false;
        for (let tries = 0; tries < subs.length; tries++) {
          const sub = subs[(rot + tries) % subs.length];
          const key = `${sub.facultyId}-${day}-${period}`;
          if (!busy.has(key)) {
            busy.add(key);
            timetable.push({ id: id('tt'), sectionId: sec.id, day, period, subjectId: sub.id, facultyId: sub.facultyId });
            rot = (rot + tries + 1) % subs.length;
            placed = true;
            break;
          }
        }
        if (!placed) timetable.push({ id: id('tt'), sectionId: sec.id, day, period, subjectId: null, facultyId: null, note: 'Library / Sports' });
      }
    }
  }

  // Attendance: last ~35 calendar days, Mon-Sat; leave a few recent slots unmarked to demo "Missed Attendance"
  for (let back = 35; back >= 1; back--) {
    const date = addDays(today, -back);
    const dow = new Date(ymd(date) + 'T00:00:00').getDay(); // 0 Sun
    if (dow === 0) continue;
    for (const sec of sections) {
      const secStudents = students.filter((s) => s.sectionId === sec.id);
      for (const slot of timetable.filter((x) => x.sectionId === sec.id && x.day === dow && x.subjectId)) {
        if (back === 1 && slot.period >= 5) continue; // missed yesterday afternoon
        if (back === 2 && slot.period === 3 && sec === sections[0]) continue;
        const absentees = secStudents.filter((s) => r() > s._p).map((s) => s.id);
        attendance.push({ id: id('att'), date: ymd(date), period: slot.period, sectionId: sec.id, subjectId: slot.subjectId, facultyId: slot.facultyId, absentees, total: secStudents.length, markedBy: slot.facultyId, markedAt: ymd(date) + 'T1' + slot.period + ':00:00' });
      }
    }
  }

  // Previous semester examination (published) with a few failures -> backlogs
  const exams = [], marks = [];
  const prevSubs = subjects.filter((s) => !s.current);
  if (prevSubs.length) {
    const ex = {
      id: id('exm'),
      name: 'Semester End Examinations — May 2026',
      type: 'regular',
      academicYear: '2025-26',
      subjectIds: prevSubs.map((s) => s.id),
      sectionIds: [...new Set(prevSubs.map((s) => s.sectionId))],
      status: 'published',
      publishedAt: '2026-07-02T10:00:00Z',
      schedule: prevSubs.map((s, i) => ({ subjectId: s.id, date: `2026-05-${String(11 + (i % 5) * 2).padStart(2, '0')}`, session: 'FN' })),
      feePerSubject: 0,
    };
    exams.push(ex);
    for (const sub of prevSubs) {
      for (const st of students.filter((s) => s.sectionId === sub.sectionId)) {
        const a = Math.min(0.98, Math.max(0.2, st._ability + (r() - 0.5) * 0.3));
        const internal = Math.round(Math.max(10, Math.min(40, 40 * (a + 0.1))));
        const external = Math.round(Math.max(5, Math.min(60, 60 * (a - 0.05 + (r() - 0.5) * 0.2))));
        marks.push({ id: id('mrk'), examId: ex.id, subjectId: sub.id, studentId: st.id, internal, external, absent: false });
      }
    }
  }

  // Current semester end exams (scheduled) – hall tickets depend on attendance + fees
  const curSubs = subjects.filter((s) => s.current);
  const examStart = addDays(today, 16);
  exams.push({
    id: id('exm'),
    name: 'Semester End Examinations — Dec 2026',
    type: 'regular',
    academicYear: ay,
    subjectIds: curSubs.map((s) => s.id),
    sectionIds: sections.map((s) => s.id),
    status: 'scheduled',
    schedule: curSubs.map((s) => {
      const idx = subjects.filter((x) => x.sectionId === s.sectionId && x.current).indexOf(s);
      return { subjectId: s.id, date: ymd(addDays(examStart, idx * 2)), session: s.sem >= 5 ? 'AN' : 'FN' };
    }),
    feePerSubject: 0,
  });

  // Fees
  const invoices = [], payments = [];
  let receiptNo = 1000;
  const pay = (inv, amount, daysAgo, mode) => {
    const p = { id: id('pay'), invoiceId: inv.id, studentId: inv.studentId, amount, mode, ref: `TXN${int(10000000, 99999999)}`, date: ymd(addDays(today, -daysAgo)), receiptNo: `RCPT-${t.code}-${++receiptNo}` };
    payments.push(p);
    inv.paid += amount;
  };
  const mkInv = (st, title, items, due) => {
    const inv = { id: id('inv'), studentId: st.id, title, items, amount: items.reduce((a, b) => a + b.amount, 0), paid: 0, dueDate: due, createdAt: ymd(addDays(today, -120)) };
    invoices.push(inv);
    return inv;
  };

  // Hostel
  const hostelBlocks = [
    { id: id('blk'), name: 'Krishna Block', gender: 'M', warden: 'M. Prakash' },
    { id: id('blk'), name: 'Godavari Block', gender: 'F', warden: 'R. Sujatha' },
  ];
  const rooms = [];
  for (const b of hostelBlocks) {
    for (const floor of [1, 2]) {
      for (let k = 1; k <= 6; k++) rooms.push({ id: id('rm'), blockId: b.id, number: `${floor}0${k}`, capacity: k === 6 ? 2 : 3, type: k === 6 ? 'Double · AC' : 'Triple · Non-AC', feePerYear: k === 6 ? 110000 : 85000, occupants: [] });
    }
  }

  // Transport
  const routes = [
    { id: id('rt'), code: 'R1', name: 'Kukatpally – Campus', busNo: 'TS08 UB 4521', driver: 'Yadagiri', driverPhone: '9848011122', capacity: 45, fee: 25000, stops: [{ name: 'KPHB Colony', time: '07:20' }, { name: 'JNTU', time: '07:30' }, { name: 'Miyapur X Roads', time: '07:45' }, { name: 'Campus', time: '08:30' }] },
    { id: id('rt'), code: 'R2', name: 'Uppal – Campus', busNo: 'TS08 UB 4522', driver: 'Venkatesh', driverPhone: '9848011133', capacity: 45, fee: 25000, stops: [{ name: 'Uppal Depot', time: '07:10' }, { name: 'Tarnaka', time: '07:25' }, { name: 'Secunderabad', time: '07:45' }, { name: 'Campus', time: '08:30' }] },
    { id: id('rt'), code: 'R3', name: 'LB Nagar – Campus', busNo: 'TS08 UB 4523', driver: 'Mallesh', driverPhone: '9848011144', capacity: 40, fee: 28000, stops: [{ name: 'LB Nagar', time: '06:55' }, { name: 'Dilsukhnagar', time: '07:10' }, { name: 'Ameerpet', time: '07:40' }, { name: 'Campus', time: '08:30' }] },
    { id: id('rt'), code: 'R4', name: 'Kompally – Campus', busNo: 'TS08 UB 4524', driver: 'Srisailam', driverPhone: '9848011155', capacity: 3, fee: 20000, stops: [{ name: 'Kompally', time: '07:40' }, { name: 'Medchal', time: '08:00' }, { name: 'Campus', time: '08:25' }] },
  ];
  routes.forEach((rt) => rt.stops.forEach((s, i) => { s.id = `${rt.code}-S${i + 1}`; }));
  let cardSeq = 5000;

  students.forEach((st, i) => {
    const prog = programmes.find((p) => p.id === st.programmeId);
    const inv = mkInv(st, `Tuition & Development Fee ${ay}`, [{ name: 'Tuition Fee', amount: prog.annualFee }, { name: 'Development Fee', amount: 10000 }, { name: 'Library & Lab Fee', amount: 5000 }], '2026-08-31');
    const roll = r();
    if (roll < 0.88) pay(inv, inv.amount, int(60, 110), pick(['UPI', 'Net Banking', 'Card', 'DD']));
    else if (roll < 0.95) pay(inv, Math.round(inv.amount / 2), int(60, 110), 'UPI');

    const examInv = mkInv(st, 'Semester End Exam Fee — Dec 2026', [{ name: 'Exam Fee', amount: 1800 }], ymd(addDays(today, 7)));
    if (r() < 0.86) pay(examInv, examInv.amount, int(1, 10), 'UPI');

    const wantsHostel = i % 3 === 0;
    if (wantsHostel) {
      const blk = hostelBlocks.find((b) => b.gender === st.gender);
      const room = rooms.find((rm) => rm.blockId === blk.id && rm.occupants.length < rm.capacity && rm.type.startsWith('Triple'));
      if (room) {
        room.occupants.push(st.id);
        st.hostelRoomId = room.id;
        const hinv = mkInv(st, `Hostel Fee ${ay}`, [{ name: 'Room Rent', amount: room.feePerYear - 45000 }, { name: 'Mess Charges', amount: 45000 }], '2026-07-31');
        if (r() < 0.92) pay(hinv, hinv.amount, int(100, 140), 'Net Banking');
      }
    } else if (i % 3 === 1) {
      const rt = routes[Math.floor(i / 3) % 3];
      const stop = rt.stops[int(0, rt.stops.length - 2)];
      st.transport = { routeId: rt.id, stopId: stop.id, cardNo: `TC-${t.code}-${++cardSeq}`, validTill: '2027-05-31', status: 'active' };
      const tinv = mkInv(st, `Transport Fee ${ay}`, [{ name: `Bus Fee (${rt.code})`, amount: rt.fee }], '2026-07-31');
      if (r() < 0.9) pay(tinv, tinv.amount, int(90, 130), 'UPI');
    }
  });
  // Route R4 is deliberately full to demonstrate capacity checks
  const r4 = routes[3];
  students.filter((s) => !s.transport && !s.hostelRoomId).slice(0, r4.capacity).forEach((st) => {
    st.transport = { routeId: r4.id, stopId: r4.stops[0].id, cardNo: `TC-${t.code}-${++cardSeq}`, validTill: '2027-05-31', status: 'active' };
  });

  // LMS: content, assignments, submissions
  const content = [], assignments = [], submissions = [];
  for (const sub of curSubs) {
    content.push({ id: id('cnt'), subjectId: sub.id, title: `Unit 1 — Introduction to ${sub.name}`, type: 'notes', url: 'https://example.org/notes/unit1.pdf', createdAt: ymd(addDays(today, -40)), facultyId: sub.facultyId });
    content.push({ id: id('cnt'), subjectId: sub.id, title: `Unit 2 lecture recording`, type: 'video', url: 'https://example.org/video/unit2', createdAt: ymd(addDays(today, -20)), facultyId: sub.facultyId });
    const a = { id: id('asg'), subjectId: sub.id, title: `Assignment 1 — ${sub.name}`, description: 'Answer all five questions from Units 1 and 2. Show working where applicable.', dueDate: ymd(addDays(today, sub.code.endsWith('1') ? -3 : 5)), maxMarks: 10, createdAt: ymd(addDays(today, -15)), facultyId: sub.facultyId };
    assignments.push(a);
    for (const st of students.filter((s) => s.sectionId === sub.sectionId)) {
      if (r() < 0.45) submissions.push({ id: id('smb'), assignmentId: a.id, studentId: st.id, text: 'Submitted answers attached.', fileName: `${st.rollNo}_${sub.code}.pdf`, submittedAt: ymd(addDays(today, -int(1, 10))) + 'T18:20:00', marks: r() < 0.5 ? int(5, 10) : null, late: false });
    }
  }

  // Placements
  const allProg = programmes.map((p) => p.id);
  const placementDrives = t.code === 'SOE'
    ? [
        { id: id('drv'), company: 'TCS', role: 'Ninja / Digital', ctcLpa: 3.6, date: ymd(addDays(today, 10)), minCgpa: 6.0, maxBacklogs: 1, years: [3, 4], programmeIds: allProg, status: 'open', description: 'Online NQT followed by technical + HR interview.' },
        { id: id('drv'), company: 'Infosys', role: 'Systems Engineer', ctcLpa: 4.0, date: ymd(addDays(today, 18)), minCgpa: 6.5, maxBacklogs: 0, years: [3, 4], programmeIds: allProg, status: 'open', description: 'HackWithInfy shortlisting.' },
        { id: id('drv'), company: 'Amazon', role: 'SDE Intern', ctcLpa: 14.0, date: ymd(addDays(today, 25)), minCgpa: 8.0, maxBacklogs: 0, years: [3], programmeIds: [programmes[0].id], status: 'open', description: 'Coding round (2 problems, 90 min).' },
        { id: id('drv'), company: 'Cyient', role: 'Graduate Engineer Trainee', ctcLpa: 3.8, date: ymd(addDays(today, -20)), minCgpa: 6.0, maxBacklogs: 2, years: [3, 4], programmeIds: allProg, status: 'closed', description: 'Completed.' },
      ]
    : [
        { id: id('drv'), company: 'Deloitte', role: 'Business Analyst', ctcLpa: 8.5, date: ymd(addDays(today, 12)), minCgpa: 6.5, maxBacklogs: 0, years: [2], programmeIds: allProg, status: 'open', description: 'Group discussion + case interview.' },
        { id: id('drv'), company: 'HDFC Bank', role: 'Relationship Manager', ctcLpa: 6.2, date: ymd(addDays(today, 20)), minCgpa: 6.0, maxBacklogs: 1, years: [2], programmeIds: allProg, status: 'open', description: 'Aptitude test + interview.' },
      ];
  const applications = [];
  const senior = students.filter((s) => s.year >= (t.code === 'SOE' ? 3 : 2));
  senior.slice(0, 6).forEach((st, i) => applications.push({ id: id('app'), driveId: placementDrives[placementDrives.length > 3 ? 3 : 0].id, studentId: st.id, status: ['selected', 'rejected', 'selected', 'shortlisted', 'rejected', 'selected'][i], appliedAt: ymd(addDays(today, -30)) }));

  const notices = [
    { id: id('ntc'), title: 'Semester End Examination timetable released', body: 'The timetable for the December 2026 Semester End Examinations is available under Examinations. Students with attendance below 75% must apply for condonation before the hall ticket download date.', audience: ['all'], createdBy: 'Controller of Examinations', createdAt: ymd(addDays(today, -2)), pinned: true },
    { id: id('ntc'), title: 'Exam fee last date', body: `Last date to pay the exam fee without fine is ${ymd(addDays(today, 7))}. Hall tickets will be withheld for unpaid students.`, audience: ['student', 'parent'], createdBy: 'Accounts Office', createdAt: ymd(addDays(today, -4)) },
    { id: id('ntc'), title: 'Faculty: complete missed attendance entries', body: 'All faculty must clear pending attendance entries in the Missed Attendance screen by Friday 5 PM.', audience: ['faculty', 'hod'], createdBy: 'Principal Office', createdAt: ymd(addDays(today, -1)) },
    { id: id('ntc'), title: 'Placement drive: registrations open', body: 'Eligible final and pre-final year students can apply for upcoming drives from the Placements module.', audience: ['student', 'tpo'], createdBy: 'Training & Placement Cell', createdAt: ymd(addDays(today, -5)) },
  ];

  // Admissions pipeline
  const admissions = [];
  const stages = ['applied', 'applied', 'verified', 'verified', 'admitted', 'rejected', 'applied'];
  programmes.forEach((p, pi) => {
    for (let k = 0; k < 4; k++) {
      const female = r() < 0.5;
      admissions.push({ id: id('adm'), applicationNo: `APP-${t.code}-26${String(pi * 10 + k + 1).padStart(3, '0')}`, name: `${pick(female ? FIRST_F : FIRST_M)} ${pick(LAST)}`, gender: female ? 'F' : 'M', programmeId: p.id, phone: `9${int(100000000, 999999999)}`, email: `applicant${pi}${k}@mail.com`, qualifyingExam: p.code === 'MBA' ? 'TS ICET' : 'TS EAMCET', rank: int(1500, 45000), interPct: int(62, 97), status: stages[(pi + k) % stages.length], appliedAt: ymd(addDays(today, -int(5, 40))), documents: { marksMemo: r() < 0.8, tc: r() < 0.7, photo: true } });
    }
  });

  // Faculty attendance (biometric / self-marked), last 10 working days
  const facultyAttendance = [];
  for (let back = 10; back >= 1; back--) {
    const dt = addDays(today, -back);
    if (new Date(ymd(dt) + 'T00:00:00').getDay() === 0) continue;
    for (const f of faculty) {
      const x = r();
      facultyAttendance.push({ id: id('fa'), facultyId: f.id, date: ymd(dt), status: x < 0.9 ? 'present' : x < 0.96 ? 'leave' : 'absent', inTime: x < 0.9 ? `0${8 + (r() < 0.8 ? 0 : 1)}:${String(int(10, 59)).padStart(2, '0')}` : null, mode: pick(['QR', 'Biometric', 'Web']) });
    }
  }

  // Curriculum: units per subject
  subjects.forEach((s) => {
    s.syllabus = [1, 2, 3, 4, 5].map((u) => ({ unit: u, title: `Unit ${u}: ${['Fundamentals', 'Core Concepts', 'Techniques & Methods', 'Applications', 'Advanced Topics'][u - 1]} of ${s.name}`, hours: int(8, 12), covered: s.current ? u <= 2 + (r() < 0.5 ? 1 : 0) : true }));
  });

  // Academic calendar
  const academicCalendar = [
    { id: id('cal'), title: 'Commencement of Odd Semester classes', date: '2026-08-04', type: 'academic' },
    { id: id('cal'), title: 'Mid-term examinations I', date: '2026-09-22', type: 'exam' },
    { id: id('cal'), title: 'Dasara holidays', date: '2026-10-19', endDate: '2026-10-24', type: 'holiday' },
    { id: id('cal'), title: 'Mid-term examinations II', date: '2026-11-17', type: 'exam' },
    { id: id('cal'), title: 'Last instruction day', date: ymd(addDays(today, 9)), type: 'academic' },
    { id: id('cal'), title: 'Semester End Examinations begin', date: ymd(addDays(today, 16)), type: 'exam' },
    { id: id('cal'), title: 'Even Semester begins', date: '2027-01-18', type: 'academic' },
  ];

  // Exam halls for seating
  const examHalls = [
    { id: id('hall'), name: 'A-101', block: 'Academic Block A', rows: 6, cols: 5 },
    { id: id('hall'), name: 'A-102', block: 'Academic Block A', rows: 6, cols: 5 },
    { id: id('hall'), name: 'B-201', block: 'Academic Block B', rows: 8, cols: 6 },
  ];

  // strip private generator fields
  students.forEach((s) => { delete s._p; delete s._ability; });

  return {
    schemaVersion: 1,
    tenant: { code: t.code, name: t.name, shortName: t.shortName, city: t.city, academicYear: ay, semesterType: 'Odd', logoText: t.code },
    regulations: [regulation],
    departments, programmes, sections, subjects, faculty, students, users,
    timetable, attendance, condonations: [],
    content, assignments, submissions,
    exams, marks, suppRegistrations: [],
    invoices, payments,
    hostelBlocks, rooms, routes,
    placementDrives, applications,
    notices,
    admissions, facultyAttendance, academicCalendar, examHalls, seating: [], qrSessions: [],
    examRegistrations: [], aiNotebooks: [], interviews: [], resumes: [],
    passwordResets: [],
    audit: [{ at: new Date().toISOString(), user: 'system', action: 'Demo data seeded' }],
  };
}

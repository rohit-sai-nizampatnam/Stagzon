import React, { useEffect, useMemo, useState } from 'react';
import { get } from '../api.js';
import { useRouter } from '../ctx.jsx';
import { inr, cls } from '../ui.jsx';

const MODULES = [
  { icon: '👥', name: 'Student Management', text: 'Admissions pipeline from CUET / NEET application to enrolment, student profiles, documents and certificates, bulk CSV import.', points: ['Applied → verified → admitted', 'Bonafide, study & transfer certificates', 'Parent access to ward records'] },
  { icon: '🏛', name: 'Academic Management', text: 'Constituent colleges, Schools of Eminence, programmes, regulations (UGC CBCS, NMC CBME), curriculum and academic calendar.', points: ['CBCS · MEME · ABC ready', 'Syllabus coverage tracking', 'Regulation-driven rules'] },
  { icon: '🗓', name: 'Timetable', text: 'Class and faculty timetables with period allocation and automatic clash detection across every unit.', points: ['Section & faculty views', 'Clinical posting slots', 'Clash-free editing'] },
  { icon: '✔', name: 'Attendance', text: 'Period-wise marking, QR check-in, faculty attendance, missed-entry tracking and shortage reports.', points: ['Rotating 5-minute QR codes', 'Missed attendance alerts', '75% / condonation rules'] },
  { icon: '📝', name: 'Examinations', text: 'Exam scheduling, eligibility, condonation, hall tickets, exam fees, seating plans and supplementary registration.', points: ['Hall tickets withheld automatically', 'Interleaved seating plans', 'Supplementary exams'] },
  { icon: '✎', name: 'Evaluation', text: 'Marks entry with validation, moderation flags and Controller of Examinations verification before results are locked.', points: ['All-or-nothing validation', 'Moderation review', 'Verify & lock per subject'] },
  { icon: '🎓', name: 'Results', text: 'UGC 10-point grading, SGPA / CGPA, backlogs, printable grade cards and subject-wise pass analysis.', points: ['Grade cards', 'Backlog tracking', 'Pass % by subject'] },
  { icon: '₹', name: 'Finance & Fees', text: 'Official MRV fee structure — tuition, miscellaneous, hostel, transport and examination fees — online payments and receipts.', points: ['MQ / NRI fee rules', 'Online & counter collection', 'Duplicate-safe invoicing'] },
  { icon: '📊', name: 'Analytics & Reports', text: 'Unit-wise dashboards for leadership: attendance trends, performance, fee collection and syllabus coverage.', points: ['Unit & programme reports', 'CSV exports', 'AI insights'] },
  { icon: '🏨', name: 'Hostel, Transport & Placements', text: 'Room allotment, bus routes with transport cards, and internship / placement drives with industry collaborators.', points: ['Gender & capacity rules', 'Transport card', 'Eligibility by CGPA'] },
];

const AI = [
  ['Ask Qampus', 'Every role asks questions in plain English and gets answers from live MRV records.'],
  ['AI study notebooks', 'Upload a PDF or notes; get summaries, quizzes, flashcards and document chat.'],
  ['AI mock interviews', 'Role-specific interview practice with a score and feedback on every answer.'],
  ['AI resume builder', 'A resume built from the student’s ERP record, CGPA and projects.'],
  ['Skill assessments', 'Job-specific tests scored on the server, with a job-readiness view.'],
  ['Question paper generator', 'Faculty draft model papers from syllabus units with Bloom’s levels.'],
  ['Leadership insights', 'The Vice-Chancellor sees prioritised risks across units.'],
];

const ROLES = [
  ['Vice-Chancellor', 'Institution-wide dashboards, analytics and AI insights'],
  ['Deans / Principals', 'Unit students, attendance, evaluation and reports'],
  ['Faculty', 'Timetable, QR attendance, course content, marks, question papers'],
  ['Controller of Examinations', 'Schedules, eligibility, seating, verification, results'],
  ['Finance Office', 'Fee structure, invoices, collections and receipts'],
  ['Students', 'Attendance, assignments, hall tickets, results, fees, AI studio'],
  ['Parents', 'Ward attendance, examinations, results and fee status'],
  ['Warden · Placement · Admin', 'Hostel, drives, users, audit log and system health'],
];

export default function Landing() {
  const { go } = useRouter();
  const [ov, setOv] = useState(null);
  const [err, setErr] = useState('');
  useEffect(() => { get('/api/public/overview').then((r) => setOv(r.data)).catch(() => setErr('Live figures are unavailable right now.')); }, []);
  const u = ov?.university;
  const schools = ov?.units.filter((x) => x.type === 'school') || [];
  const colleges = ov?.units.filter((x) => x.type === 'constituent') || [];
  const nav = (id) => (e) => { e.preventDefault(); document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' }); };

  return (
    <div className="lp">
      <header className="lp-nav">
        <div className="lp-wrap row between">
          <div className="row gap"><img src="/mrv-logo.png" alt="MRV" className="lp-logo" /><div><b className="lp-q">Qampus</b><small>Malla Reddy Vishwavidyapeeth</small></div></div>
          <nav className="row gap lp-links">
            <a href="#modules" onClick={nav('modules')}>Modules</a><a href="#schools" onClick={nav('schools')}>Schools</a><a href="#programmes" onClick={nav('programmes')}>Programmes</a><a href="#ai" onClick={nav('ai')}>AI</a><a href="#portals" onClick={nav('portals')}>Portals</a>
            <button className="btn orange" onClick={() => go('/login')}>Sign in</button>
          </nav>
        </div>
      </header>

      <section className="lp-hero">
        <div className="lp-wrap lp-hero-in">
          <div>
            <div className="lp-kicker">MALLA REDDY VISHWAVIDYAPEETH · (Deemed to be University), Hyderabad</div>
            <h1>One connected campus.<br /><span>Every student, class, exam and rupee.</span></h1>
            <p>Qampus is MRV’s AI-powered ERP, connecting its seven constituent colleges and the Schools of Eminence on one record. It runs admissions, academics, attendance, examinations, results, fees and analytics.</p>
            <div className="row gap wrap">
              <button className="btn orange lg" onClick={() => go('/login')}>Sign in to Qampus</button>
              <a className="btn ghost-w lg" href="#modules" onClick={nav('modules')}>Explore modules</a>
              <a className="btn ghost-w lg" href={u?.admissionsUG || 'https://admissions.mrvv.edu.in/application-form-academic-year-2026'} target="_blank" rel="noreferrer">Admissions 2026-27 ↗</a>
            </div>
            <p className="lp-rec">{u?.recognition || 'Recognised under section 3 of The UGC Act, 1956.'}</p>
          </div>
          <div className="lp-stats">{(u?.strengths || []).map((s) => <div key={s.label}><b>{s.value}</b><span>{s.label}</span></div>)}</div>
        </div>
      </section>

      <section className="lp-band">
        <div className="lp-wrap lp-band-in">
          <div><b>{ov?.totals.constituent ?? 7}</b><span>Constituent colleges</span></div>
          <div><b>{ov?.totals.schools ?? 8}</b><span>Schools of Eminence</span></div>
          <div><b>{ov?.totals.programmes ?? '150+'}</b><span>Programmes on Qampus</span></div>
          <div><b>{ov ? ov.totals.intake.toLocaleString('en-IN') : '—'}</b><span>Seats in the 2025-26 fee notification</span></div>
        </div>
      </section>

      <section id="modules" className="lp-sec">
        <div className="lp-wrap">
          <h2>Everything MRV runs, in one ERP</h2>
          <p className="lp-sub">Ten connected modules share one student record, so every office works from the same data.</p>
          <div className="lp-grid">{MODULES.map((m) => <div key={m.name} className="lp-card"><div className="lp-ic">{m.icon}</div><h3>{m.name}</h3><p>{m.text}</p><ul>{m.points.map((p) => <li key={p}>{p}</li>)}</ul></div>)}</div>
        </div>
      </section>

      <section id="schools" className="lp-sec alt">
        <div className="lp-wrap">
          <h2>Schools of Eminence</h2>
          <p className="lp-sub">Interdisciplinary programmes with a flexible curriculum, MEME options, CBCS and the Academic Bank of Credits, each managed in its own Qampus unit.</p>
          {err && <p className="muted">{err}</p>}
          <div className="lp-grid">{schools.map((s) => (
            <div key={s.code} className="lp-unit" style={{ '--c': s.color }}>
              <div className="lp-flag" />
              <h3>{s.name}</h3>
              <div className="lp-meta">{[`${s.programmes} programme${s.programmes === 1 ? '' : 's'}`, ...s.levels.filter((l) => l !== 'Fellowship'), ...(s.levels.includes('Fellowship') ? ['Fellowships'] : [])].join(' · ')}</div>
              <ul>{s.highlights.slice(0, 4).map((h) => <li key={h}>{h}</li>)}</ul>
              <a href={s.website} target="_blank" rel="noreferrer">School page ↗</a>
            </div>
          ))}</div>
          <h2 className="mt2">Constituent colleges</h2>
          <div className="lp-grid five">{colleges.map((c) => (
            <a key={c.code} className="lp-college" style={{ '--c': c.color }} href={c.website} target="_blank" rel="noreferrer"><b>{c.code}</b><span>{c.name}</span><small>{c.programmes} programme{c.programmes === 1 ? '' : 's'} · intake {c.intake.toLocaleString('en-IN')}</small></a>
          ))}</div>
        </div>
      </section>

      <Programmes units={ov?.units || []} />

      <section id="ai" className="lp-sec dark">
        <div className="lp-wrap">
          <h2>AI built into everyday work</h2>
          <p className="lp-sub">Qampus uses Amazon Bedrock when it is switched on. A built-in engine keeps every AI feature working without it.</p>
          <div className="lp-grid">{AI.map(([t, d]) => <div key={t} className="lp-card dark"><h3>✦ {t}</h3><p>{d}</p></div>)}</div>
        </div>
      </section>

      <section id="portals" className="lp-sec">
        <div className="lp-wrap">
          <h2>A portal for every role</h2>
          <div className="lp-roles">{ROLES.map(([r, d]) => <div key={r}><b>{r}</b><span>{d}</span></div>)}</div>
          <div className="lp-trust">
            <div><h3>Secure by design</h3><p>Role and record-level access, hashed passwords, signed sessions, login lockout and a full audit log.</p></div>
            <div><h3>Keeps working</h3><p>Saved copies when the network drops, automatic backups with self-recovery, and duplicate-safe payments.</p></div>
            <div><h3>Academic framework</h3><p>{(u?.academicFramework || []).join(' · ')}</p></div>
          </div>
        </div>
      </section>

      <section className="lp-sec alt">
        <div className="lp-wrap">
          <h2>Collaborators</h2>
          <div className="lp-chips">{(u?.collaborators || []).map((c) => <span key={c}>{c}</span>)}</div>
        </div>
      </section>

      <section className="lp-cta">
        <div className="lp-wrap row between wrap gap">
          <div><h2>Ready to sign in?</h2><p>Students, parents, faculty and staff use their Qampus credentials issued by MRV.</p></div>
          <button className="btn orange lg" onClick={() => go('/login')}>Sign in to Qampus</button>
        </div>
      </section>

      <footer className="lp-foot">
        <div className="lp-wrap lp-foot-in">
          <div><div className="row gap"><img src="/mrv-logo.png" alt="" className="lp-logo sm" /><b>Malla Reddy Vishwavidyapeeth</b></div><p>{u?.sponsor ? `Sponsored by the ${u.sponsor}.` : ''} {u ? `${u.campusAcres}-acre campus, ${u.city}, ${u.state}.` : ''}</p></div>
          <div><b>University</b>{u && [['About MRV', u.links.about], ['Vision & Mission', u.links.vision], ['Management', u.links.management], ['UGC Public Self-Disclosure', u.links.ugcDisclosure], ['MRV Policies', u.links.policies]].map(([t, h]) => <a key={t} href={h} target="_blank" rel="noreferrer">{t}</a>)}</div>
          <div><b>Students</b>{u && [['Fee details 2025-26', u.links.feeDetails], ['Grievance registration', u.links.grievance], ['Ombudsperson', u.links.ombudsperson], ['Careers', u.links.careers], ['Contact', u.links.contact]].map(([t, h]) => <a key={t} href={h} target="_blank" rel="noreferrer">{t}</a>)}</div>
        </div>
        <div className="lp-wrap lp-copy">© {new Date().getFullYear()} Malla Reddy Vishwavidyapeeth, Hyderabad · Qampus ERP</div>
      </footer>
    </div>
  );
}

function Programmes({ units }) {
  const [rows, setRows] = useState(null);
  const [f, setF] = useState({ q: '', unit: '', level: '' });
  useEffect(() => { get('/api/public/programmes').then((r) => setRows(r.data)).catch(() => setRows([])); }, []);
  const list = useMemo(() => (rows || []).filter((p) => (!f.unit || p.unit === f.unit) && (!f.level || p.level === f.level) && (!f.q || p.name.toLowerCase().includes(f.q.toLowerCase()))), [rows, f]);
  const levels = ['UG', 'PG', 'Integrated', 'Super-speciality', 'PhD', 'Fellowship'];
  return (
    <section id="programmes" className="lp-sec">
      <div className="lp-wrap">
        <h2>Programmes &amp; fee structure</h2>
        <p className="lp-sub">Every programme in Qampus with its intake, duration and fees, as published in MRV’s 2025-26 fee notification.</p>
        <div className="row gap wrap lp-filters">
          <input className="input" placeholder="Search programmes (e.g. MBBS, Physiotherapy, Digital Health)" value={f.q} onChange={(e) => setF({ ...f, q: e.target.value })} />
          <select className="input" value={f.unit} onChange={(e) => setF({ ...f, unit: e.target.value })}><option value="">All colleges & schools</option>{units.map((u) => <option key={u.code} value={u.code}>{u.code} — {u.name}</option>)}</select>
          <select className="input" value={f.level} onChange={(e) => setF({ ...f, level: e.target.value })}><option value="">All levels</option>{levels.map((l) => <option key={l}>{l}</option>)}</select>
        </div>
        <div className="tbl-wrap lp-table"><table className="tbl">
          <thead><tr><th>Programme</th><th>Unit</th><th>Level</th><th className="num">Intake</th><th>Duration</th><th className="num">Tuition / year</th><th className="num">Misc.</th></tr></thead>
          <tbody>{list.slice(0, 60).map((p) => <tr key={p.code}><td>{p.name}{p.nri ? <small className="muted"> · NRI {p.nri.intake} seats{p.nri.tuition !== p.tuition ? ` @ ${inr(p.nri.tuition)}` : ''}</small> : null}</td><td>{p.unit}</td><td>{p.level}</td><td className="num">{p.intake ?? '—'}</td><td>{p.duration || `${p.years} yrs`}</td><td className="num">{p.tuition == null ? 'As notified' : inr(p.tuition)}</td><td className="num nowrap">{p.misc ? `${inr(p.misc)} ${p.miscRule === 'yearly' ? '/ yr' : '(1st yr)'}` : '—'}</td></tr>)}</tbody>
        </table></div>
        <p className="muted small">{rows ? `${list.length} of ${rows.length} programmes${list.length > 60 ? ' · refine the search to see more' : ''}.` : 'Loading…'} Fees are per year. The official notice is on mrvv.edu.in.</p>
      </div>
    </section>
  );
}

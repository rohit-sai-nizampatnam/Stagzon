import React, { useState } from 'react';
import { useAuth } from '../ctx.jsx';
import { post, del } from '../api.js';
import { useApi, State, Card, Badge, Table, Btn, Field, Input, Select, Tabs, Stat, useAction, printArea, Empty, cls } from '../ui.jsx';

const SourceBadge = ({ s }) => (s ? <Badge tone={s === 'bedrock' ? 'blue' : 'grey'}>{s === 'bedrock' ? 'Amazon Bedrock' : 'Offline AI engine'}</Badge> : null);

// Extract text from PDF in the browser with pdf.js (served from /vendor). Falls back to paste.
async function readFileText(file) {
  if (/\.pdf$/i.test(file.name) || file.type === 'application/pdf') {
    const url = '/vendor/pdf.min.mjs';
    const pdfjs = await import(/* @vite-ignore */ url);
    pdfjs.GlobalWorkerOptions.workerSrc = '/vendor/pdf.worker.min.mjs';
    const doc = await pdfjs.getDocument({ data: await file.arrayBuffer() }).promise;
    let out = '';
    for (let i = 1; i <= Math.min(doc.numPages, 60); i++) {
      const page = await doc.getPage(i);
      out += (await page.getTextContent()).items.map((x) => x.str).join(' ') + '\n';
    }
    if (out.trim().length < 50) throw new Error('This PDF has no selectable text (scanned image). Paste the text instead.');
    return out;
  }
  if (file.size > 2 * 1024 * 1024) throw new Error('File too large (max 2 MB for text files)');
  return file.text();
}

export default function AIStudio() {
  const { user } = useAuth();
  if (user.role === 'student') return <StudentAI />;
  return <StaffAI role={user.role} />;
}

function StudentAI() {
  const [tab, setTab] = useState('notebook');
  return <div className="stack"><Tabs value={tab} onChange={setTab} tabs={[{ value: 'notebook', label: 'Study notebooks' }, { value: 'interview', label: 'Mock interview' }, { value: 'resume', label: 'Resume builder' }, { value: 'assess', label: 'Skill assessments' }, { value: 'ready', label: 'Job readiness' }]} />
    {tab === 'notebook' && <Notebooks />}{tab === 'interview' && <Interview />}{tab === 'resume' && <Resume />}{tab === 'assess' && <Assess />}{tab === 'ready' && <Readiness />}</div>;
}

function Notebooks() {
  const list = useApi('/api/ai/notebooks');
  const [sel, setSel] = useState(null);
  const [f, setF] = useState({ title: '', text: '', sourceName: '' });
  const [err, setErr] = useState('');
  const [run, busy] = useAction();
  const onFile = async (e) => {
    const file = e.target.files[0]; if (!file) return; setErr('');
    try { const text = await readFileText(file); setF({ title: f.title || file.name.replace(/\.\w+$/, ''), text, sourceName: file.name }); }
    catch (x) { setErr(x.message?.includes('Failed to fetch') || x.message?.includes('import') ? 'PDF reader could not load — paste the text instead.' : x.message); }
  };
  return (
    <div className="split">
      <Card title="My notebooks" pad={false}>
        <State q={list} empty="No notebooks yet — create one.">{(rows) => <div className="list">{rows.map((n) => <button key={n.id} className={cls('li', sel === n.id && 'on')} onClick={() => setSel(n.id)}><b>{n.title}</b><small>{n.sourceName} · {Math.round(n.chars / 1000)}k chars</small></button>)}</div>}</State>
        <button className="li" onClick={() => setSel(null)}><b>+ New notebook</b></button>
      </Card>
      {sel ? <Notebook id={sel} key={sel} onDeleted={() => { setSel(null); list.reload(); }} /> : (
        <Card title="New study notebook">
          <form className="stack" onSubmit={(e) => { e.preventDefault(); run(() => post('/api/ai/notebooks', f), 'Notebook created').then((r) => { list.reload(); setSel(r.id); setF({ title: '', text: '', sourceName: '' }); }).catch(() => {}); }}>
            <Field label="Title"><Input value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} required placeholder="e.g. Data Structures — Unit 2" /></Field>
            <Field label="Upload PDF / TXT (optional)"><input type="file" accept=".pdf,.txt,.md" onChange={onFile} /></Field>
            {err && <div className="alert err">{err}</div>}
            <Field label="Notes or document text" hint={`${f.text.length} characters (min 200)`}><textarea className="input" rows={10} value={f.text} onChange={(e) => setF({ ...f, text: e.target.value })} required /></Field>
            <Btn busy={busy}>Create notebook</Btn>
          </form>
        </Card>
      )}
    </div>
  );
}

function Notebook({ id, onDeleted }) {
  const q = useApi(`/api/ai/notebooks/${id}`);
  const [tool, setTool] = useState('summary');
  const [out, setOut] = useState({});
  const [question, setQuestion] = useState('');
  const [answers, setAnswers] = useState({});
  const [flip, setFlip] = useState({});
  const [run, busy] = useAction();
  const gen = (t, body) => run(() => post(`/api/ai/notebooks/${id}/${t}`, body)).then((r) => { setOut((o) => ({ ...o, [t]: r })); if (t === 'chat') { setQuestion(''); q.reload(); } }).catch(() => {});
  return (
    <State q={q}>{(nb) => (
      <Card title={nb.title} actions={<Btn small kind="danger" onClick={() => window.confirm('Delete this notebook?') && run(() => del(`/api/ai/notebooks/${id}`), 'Deleted').then(onDeleted)}>Delete</Btn>}>
        <Tabs value={tool} onChange={setTool} tabs={[{ value: 'summary', label: 'Summary' }, { value: 'quiz', label: 'Quiz' }, { value: 'flashcards', label: 'Flashcards' }, { value: 'chat', label: 'Chat with document' }]} />
        <div className="mt stack">
          {tool !== 'chat' && <div className="row gap"><Btn kind="ai" busy={busy} onClick={() => gen(tool)}>✦ Generate {tool}</Btn><SourceBadge s={out[tool]?.source} /></div>}
          {tool === 'summary' && out.summary && <><ul>{out.summary.summary.map((s, i) => <li key={i}>{s}</li>)}</ul><div className="row gap wrap">{(out.summary.keyTerms || []).map((k) => <Badge key={k}>{k}</Badge>)}</div></>}
          {tool === 'quiz' && out.quiz && (out.quiz.questions.length ? out.quiz.questions.map((qq, i) => (
            <div key={i} className="quiz"><b>{i + 1}. {qq.question}</b>{qq.options.map((o, j) => <button key={j} className={cls('opt', answers[i] !== undefined && (j === qq.answer ? 'right' : answers[i] === j ? 'wrong' : ''))} onClick={() => setAnswers({ ...answers, [i]: j })} disabled={answers[i] !== undefined}>{o}</button>)}{answers[i] !== undefined && <small className="muted">{qq.explanation}</small>}</div>
          )) : <Empty>Not enough content to build a quiz — add more notes.</Empty>)}
          {tool === 'quiz' && out.quiz?.questions.length > 0 && <div><b>Score: {Object.entries(answers).filter(([i, a]) => out.quiz.questions[i]?.answer === a).length}/{out.quiz.questions.length}</b></div>}
          {tool === 'flashcards' && out.flashcards && <div className="cards">{out.flashcards.cards.map((c, i) => <button key={i} className={cls('flash', flip[i] && 'back')} onClick={() => setFlip({ ...flip, [i]: !flip[i] })}>{flip[i] ? c.back : c.front}</button>)}</div>}
          {tool === 'chat' && <>
            <div className="chat">{nb.chat.map((m, i) => <div key={i}><div className="bubble me">{m.q}</div><div className="bubble ai">{m.a} <SourceBadge s={m.source} /></div></div>)}{!nb.chat.length && <p className="muted">Ask anything about this document. Answers come only from your notes.</p>}</div>
            <form className="row gap" onSubmit={(e) => { e.preventDefault(); question.trim() && gen('chat', { question }); }}><Input value={question} onChange={(e) => setQuestion(e.target.value)} placeholder="e.g. What is the difference between a stack and a queue?" /><Btn busy={busy}>Ask</Btn></form>
          </>}
        </div>
      </Card>
    )}</State>
  );
}

function Interview() {
  const [role, setRole] = useState('Software Engineer');
  const [iv, setIv] = useState(null);
  const [answer, setAnswer] = useState('');
  const [log, setLog] = useState([]);
  const [done, setDone] = useState(null);
  const [run, busy] = useAction();
  const start = () => run(() => post('/api/ai/interview/start', { role })).then((r) => { setIv(r); setLog([]); setDone(null); }).catch(() => {});
  const send = (e) => { e.preventDefault(); run(() => post(`/api/ai/interview/${iv.id}/answer`, { answer })).then((r) => { setLog([...log, { q: iv.question, a: answer, fb: r.feedback }]); setAnswer(''); if (r.finished) { setDone(r.overall); setIv({ ...iv, question: null }); } else setIv({ ...iv, ...r.next }); }).catch(() => {}); };
  return (
    <Card title="AI mock interview" actions={<><Select value={role} onChange={(e) => setRole(e.target.value)} options={['Software Engineer', 'Data Analyst', 'Core Engineer', 'Business Analyst']} /><Btn small kind="ai" busy={busy} onClick={start}>{iv ? 'Restart' : 'Start interview'}</Btn></>}>
      {!iv && <p className="muted">Practise a 5-question interview. Each answer gets a score out of 10, tips and an improved version.</p>}
      <div className="stack">
        {log.map((l, i) => <div key={i} className="iv"><b>Q{i + 1}. {l.q}</b><p className="bubble me">{l.a}</p><div className="bubble ai"><b>{l.fb.score}/10</b> <SourceBadge s={l.fb.source} /><ul>{(l.fb.feedback || []).map((t, k) => <li key={k}>{t}</li>)}</ul>{l.fb.improved && <small className="muted">{l.fb.improved}</small>}</div></div>)}
        {iv?.question && <form className="stack" onSubmit={send}><b>Q{iv.index + 1}/{iv.total}. {iv.question}</b><textarea className="input" rows={4} value={answer} onChange={(e) => setAnswer(e.target.value)} placeholder="Type your answer as you would say it…" /><Btn busy={busy} disabled={answer.trim().length < 10}>Submit answer</Btn></form>}
        {done != null && <div className="alert ok">Interview complete — overall score <b>{done}/10</b>.</div>}
      </div>
    </Card>
  );
}

function Resume() {
  const [f, setF] = useState({ targetRole: 'Software Engineer', skills: 'Java, Python, SQL, React', projects: 'Library management system with Java and MySQL\nAttendance tracker web app in React', achievements: 'Finalist, college hackathon 2026' });
  const [r, setR] = useState(null);
  const [run, busy] = useAction();
  return (
    <div className="split">
      <Card title="Your details"><form className="stack" onSubmit={(e) => { e.preventDefault(); run(() => post('/api/ai/resume', f), 'Resume generated').then(setR).catch(() => {}); }}>
        <Field label="Target role"><Input value={f.targetRole} onChange={(e) => setF({ ...f, targetRole: e.target.value })} /></Field>
        <Field label="Skills (comma separated)"><Input value={f.skills} onChange={(e) => setF({ ...f, skills: e.target.value })} /></Field>
        <Field label="Projects (one per line)"><textarea className="input" rows={4} value={f.projects} onChange={(e) => setF({ ...f, projects: e.target.value })} /></Field>
        <Field label="Achievements (one per line)"><textarea className="input" rows={3} value={f.achievements} onChange={(e) => setF({ ...f, achievements: e.target.value })} /></Field>
        <Btn kind="ai" busy={busy}>✦ Build resume</Btn></form></Card>
      {r ? <Card title={<>Resume <SourceBadge s={r.source} /></>} actions={<Btn small onClick={() => printArea('resume')}>Print / PDF</Btn>}>
        <div id="resume" className="doc resume"><h2>{r.name}</h2><div className="muted">{r.email} · {r.phone}</div><h4>Summary</h4><p>{r.summary}</p><h4>Education</h4><p>{r.programme}, {r.institution} — Year {r.year}{r.cgpa ? ` · CGPA ${r.cgpa}` : ''}</p><h4>Skills</h4><p>{r.skills.join(' · ')}</p><h4>Projects</h4><ul>{(r.bullets?.length ? r.bullets : r.projects).map((b, i) => <li key={i}>{b}</li>)}</ul>{r.achievements.length > 0 && <><h4>Achievements</h4><ul>{r.achievements.map((a, i) => <li key={i}>{a}</li>)}</ul></>}</div>
      </Card> : <Card><p className="muted">Your CGPA, programme and contact details are filled in from your ERP record automatically.</p></Card>}
    </div>
  );
}

function Assess() {
  const q = useApi('/api/ai/assessments');
  const [skill, setSkill] = useState(null);
  const [ans, setAns] = useState({});
  const [res, setRes] = useState(null);
  const [run, busy] = useAction();
  return (
    <State q={q}>{(list) => {
      const cur = list.find((x) => x.skill === skill);
      return (
        <div className="stack">
          <div className="row gap wrap">{list.map((x) => <Btn key={x.skill} kind={skill === x.skill ? 'primary' : 'ghost'} onClick={() => { setSkill(x.skill); setAns({}); setRes(null); }}>{x.skill}</Btn>)}</div>
          {cur && <Card title={`${cur.skill} assessment`}>
            {cur.questions.map((qq) => <div key={qq.i} className="quiz"><b>{qq.i + 1}. {qq.q}</b>{qq.options.map((o, j) => <label key={j} className={cls('opt', res && (res.review[qq.i].correct === o ? 'right' : ans[qq.i] === j ? 'wrong' : ''))}><input type="radio" name={`q${qq.i}`} checked={ans[qq.i] === j} onChange={() => setAns({ ...ans, [qq.i]: j })} disabled={!!res} /> {o}</label>)}</div>)}
            {!res ? <Btn busy={busy} disabled={Object.keys(ans).length < cur.questions.length} onClick={() => run(() => post(`/api/ai/assessments/${encodeURIComponent(cur.skill)}`, { answers: cur.questions.map((qq) => ans[qq.i]) })).then(setRes).catch(() => {})}>Submit</Btn>
              : <div className="alert ok">Score {res.correct}/{res.total} ({res.pct}%) — <b>{res.level}</b></div>}
          </Card>}
        </div>
      );
    }}</State>
  );
}

function Readiness() {
  const q = useApi('/api/ai/readiness');
  return <State q={q}>{(r) => (<div className="stack">
    <div className="grid4"><Stat label="CGPA" value={r.cgpa ?? '—'} /><Stat label="Backlogs" value={r.backlogs} tone={r.backlogs ? 'red' : 'green'} /><Stat label="Eligible drives" value={r.eligibleDrives} /><Stat label="Mock interviews" value={r.interviews} sub={r.resume ? 'Resume ready' : 'No resume yet'} /></div>
    <Card title="Open drives"><Table rows={r.drives} columns={[{ key: 'company', label: 'Company' }, { key: 'role', label: 'Role' }, { key: 'eligible', label: 'Eligible', render: (d) => (d.eligible ? <Badge tone="green">Yes</Badge> : <span className="small red-t">{d.reasons.join('; ')}</span>) }]} /></Card>
    <Card title="Assessments taken">{r.assessments.length ? r.assessments.map((a) => <Badge key={a}>{a}</Badge>) : <p className="muted">Take a skill assessment to see it here.</p>}</Card>
  </div>)}</State>;
}

function StaffAI({ role }) {
  const subs = useApi('/api/lms/subjects');
  const [sid, setSid] = useState('');
  const [paper, setPaper] = useState(null);
  const [run, busy] = useAction();
  const insights = useApi(['admin', 'principal', 'hod'].includes(role) ? '/api/ai/insights' : null);
  return (
    <div className="stack">
      {insights.data && <Card title={<>✦ Leadership insights <SourceBadge s={insights.data.source} /></>}><p><b>{insights.data.headline}</b></p><ul className="insights">{insights.data.items.map((i, k) => <li key={k}><Badge tone={{ high: 'red', medium: 'amber', low: 'blue', info: 'green' }[i.level]}>{i.area}</Badge> {i.text}</li>)}</ul></Card>}
      <Card title="✦ Question paper generator" actions={<><Select value={sid} onChange={(e) => setSid(e.target.value)} placeholder="Choose subject" options={(subs.data || []).map((s) => ({ value: s.id, label: `${s.code} · ${s.name}` }))} /><Btn kind="ai" small busy={busy} disabled={!sid} onClick={() => run(() => post('/api/ai/question-paper', { subjectId: sid }), 'Question paper drafted').then(setPaper).catch(() => {})}>Generate</Btn></>}>
        {!paper ? <p className="muted">Creates a model paper from the subject's syllabus units with Bloom's-level tagging. Review and edit before use.</p> : (
          <>
            <div id="qp" className="doc"><div className="doc-h"><img className="doc-logo" src="/mrv-logo.png" alt="Malla Reddy Vishwavidyapeeth" /><div><b>{paper.title}</b><div>Time: {paper.duration} · Max marks: {paper.maxMarks}</div></div></div>
              <h4>Part A — Answer all questions</h4><ol>{paper.partA.map((x, i) => <li key={i}>{x.q} <span className="muted small">[U{x.unit} · {x.bloom} · {x.marks}M]</span></li>)}</ol>
              <h4>Part B — Answer all questions</h4><ol>{paper.partB.map((x, i) => <li key={i}>{x.q} <span className="muted small">[U{x.unit} · {x.bloom} · {x.marks}M]</span></li>)}</ol></div>
            <div className="row gap mt"><SourceBadge s={paper.source} /><Btn small onClick={() => printArea('qp')}>Print</Btn></div>
          </>
        )}
      </Card>
    </div>
  );
}

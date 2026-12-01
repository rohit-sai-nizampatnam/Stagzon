import React, { useEffect, useRef, useState } from 'react';
import { post } from '../api.js';
import { useAuth } from '../ctx.jsx';
import { Btn, Badge } from '../ui.jsx';

const SUGGEST = {
  student: ['What is my attendance?', 'Am I eligible for the hall ticket?', 'How much fee is pending?', 'Do I have backlogs?', 'Which placement drives are open?'],
  parent: ['What is my ward’s attendance?', 'How much fee is pending?', 'Is the hall ticket released?'],
  staff: ['Who is short of attendance?', 'What are the fee dues?', 'Status of exams?', 'Hostel occupancy?'],
};

export default function AskDrawer({ onClose }) {
  const { user } = useAuth();
  const [msgs, setMsgs] = useState([{ who: 'ai', text: `Hi! I'm Ask Qampus. I answer from your live MRV records.` }]);
  const [q, setQ] = useState('');
  const [busy, setBusy] = useState(false);
  const end = useRef(null);
  useEffect(() => end.current?.scrollIntoView({ behavior: 'smooth' }), [msgs]);
  const ask = async (text) => {
    if (!text.trim() || busy) return;
    setMsgs((m) => [...m, { who: 'me', text }]); setQ(''); setBusy(true);
    try { const r = await post('/api/ai/ask', { question: text }); setMsgs((m) => [...m, { who: 'ai', text: r.answer, source: r.source, note: r.note }]); }
    catch (e) { setMsgs((m) => [...m, { who: 'ai', text: `Sorry — ${e.message}. Please try again.`, error: true }]); }
    finally { setBusy(false); }
  };
  const sug = SUGGEST[user.role] || SUGGEST.staff;
  return (
    <div className="drawer-bg" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <aside className="drawer">
        <header className="card-h"><h3>✦ Ask Qampus</h3><button className="x" onClick={onClose}>×</button></header>
        <div className="chat grow">
          {msgs.map((m, i) => <div key={i} className={`bubble ${m.who}`}>{m.text}{m.source && <div className="small mt"><Badge tone={m.source === 'bedrock' ? 'blue' : 'grey'}>{m.source === 'bedrock' ? 'Amazon Bedrock' : 'Offline engine'}</Badge></div>}</div>)}
          {busy && <div className="bubble ai">Thinking…</div>}
          <div ref={end} />
        </div>
        <div className="chips">{sug.map((s) => <button key={s} className="chip" onClick={() => ask(s)}>{s}</button>)}</div>
        <form className="row gap" onSubmit={(e) => { e.preventDefault(); ask(q); }}><input className="input" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Ask about attendance, fees, exams…" /><Btn busy={busy}>Send</Btn></form>
      </aside>
    </div>
  );
}

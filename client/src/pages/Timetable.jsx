import React, { useState } from 'react';
import { useAuth, isStudentSide } from '../ctx.jsx';
import { put } from '../api.js';
import { useApi, State, Card, Select, Tabs, useAction, cls } from '../ui.jsx';

const DAYS = ['', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const TIMES = ['', '09:00', '10:00', '11:00', '12:00', '14:00', '15:00'];

export default function Timetable() {
  const { user } = useAuth();
  const student = isStudentSide(user.role);
  const isFaculty = ['faculty', 'hod'].includes(user.role);
  const [view, setView] = useState(isFaculty ? 'mine' : 'section');
  const setup = useApi(student ? null : '/api/setup');
  const [sec, setSec] = useState('');
  const sectionId = sec || setup.data?.sections?.[0]?.id || '';
  const url = student ? '/api/timetable' : view === 'mine' ? '/api/timetable?mine=1' : sectionId ? `/api/timetable?sectionId=${sectionId}` : null;
  const q = useApi(url);
  const canEdit = ['admin', 'principal', 'hod'].includes(user.role) && view === 'section';
  const subjects = (setup.data?.subjects || []).filter((s) => s.sectionId === sectionId && s.current);
  const [run] = useAction();

  return (
    <Card title={student ? 'My weekly timetable' : 'Timetable'} actions={!student && <>
      {isFaculty && <Tabs value={view} onChange={setView} tabs={[{ value: 'mine', label: 'My timetable' }, { value: 'section', label: 'Section timetable' }]} />}
      {view === 'section' && <Select value={sectionId} onChange={(e) => setSec(e.target.value)} options={(setup.data?.sections || []).map((s) => ({ value: s.id, label: s.label }))} />}
    </>}>
      <State q={q}>{(slots) => (
        <div className="tt-wrap"><table className="tt">
          <thead><tr><th />{[1, 2, 3, 4, 5, 6].map((p) => <th key={p}>P{p}<small>{TIMES[p]}</small></th>)}</tr></thead>
          <tbody>{[1, 2, 3, 4, 5, 6].map((d) => (
            <tr key={d} className={cls(new Date().getDay() === d && 'today')}><th>{DAYS[d]}</th>{[1, 2, 3, 4, 5, 6].map((p) => {
              const cell = slots.filter((s) => s.day === d && s.period === p);
              const c = cell[0];
              return <td key={p} className={cls(!c?.subjectId && 'free')}>
                {canEdit && c ? (
                  <Select value={c.subjectId || ''} onChange={(e) => run(() => put('/api/timetable', { sectionId, day: d, period: p, subjectId: e.target.value || null }), 'Slot updated').then(q.reload).catch(q.reload)} placeholder="— Free —" options={subjects.map((s) => ({ value: s.id, label: s.code }))} />
                ) : cell.length ? cell.map((x) => <div key={x.id}><b>{x.subjectCode || ''}</b><div className="small">{x.subject}</div><div className="muted small">{view === 'mine' ? x.section.split('·').slice(-2).join('·') : x.faculty}</div></div>) : <span className="muted">—</span>}
              </td>;
            })}</tr>
          ))}</tbody>
        </table>{canEdit && <p className="muted small">Changing a slot checks faculty clashes across all sections automatically.</p>}</div>
      )}</State>
    </Card>
  );
}

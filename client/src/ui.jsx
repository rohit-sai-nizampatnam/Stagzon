import React, { useCallback, useEffect, useRef, useState, createContext, useContext } from 'react';
import { get } from './api.js';

export const inr = (n) => '₹' + Math.round(Number(n || 0)).toLocaleString('en-IN');
export const fmtDate = (s) => { if (!s) return '—'; const d = new Date(s.length === 10 ? s + 'T00:00:00' : s); return isNaN(d) ? s : d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }); };
export const cls = (...a) => a.filter(Boolean).join(' ');

// ---------- data hook with stale (offline) awareness ----------
export function useApi(url, deps = []) {
  const [state, setState] = useState({ data: null, loading: !!url, error: null, stale: false });
  const seq = useRef(0);
  const load = useCallback(async () => {
    if (!url) return;
    const my = ++seq.current;
    setState((s) => ({ ...s, loading: true, error: null }));
    try {
      const r = await get(url);
      if (my === seq.current) setState({ data: r.data, loading: false, error: null, stale: r.stale, cachedAt: r.cachedAt });
    } catch (e) {
      if (my === seq.current) setState({ data: null, loading: false, error: e, stale: false });
    }
  }, [url, ...deps]); // eslint-disable-line
  useEffect(() => { load(); }, [load]);
  return { ...state, reload: load };
}

// ---------- toasts ----------
const ToastCtx = createContext(() => {});
export const useToast = () => useContext(ToastCtx);
export function ToastProvider({ children }) {
  const [items, setItems] = useState([]);
  const push = useCallback((msg, kind = 'ok') => {
    const id = Math.random();
    setItems((x) => [...x, { id, msg, kind }]);
    setTimeout(() => setItems((x) => x.filter((i) => i.id !== id)), kind === 'err' ? 6000 : 3500);
  }, []);
  return (
    <ToastCtx.Provider value={push}>
      {children}
      <div className="toasts" role="status">{items.map((t) => <div key={t.id} className={cls('toast', t.kind)}>{t.msg}</div>)}</div>
    </ToastCtx.Provider>
  );
}

// Wraps an async action: shows toast on success/failure, prevents double submit
export function useAction() {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const run = useCallback(async (fn, okMsg) => {
    if (busy) return;
    setBusy(true);
    try { const r = await fn(); if (okMsg) toast(typeof okMsg === 'function' ? okMsg(r) : okMsg); return r; }
    catch (e) { toast(e.message || 'Something went wrong', 'err'); if (e.details?.errors) console.warn(e.details.errors); throw e; }
    finally { setBusy(false); }
  }, [busy, toast]);
  return [run, busy];
}

// ---------- primitives ----------
export const Card = ({ title, actions, children, className, pad = true }) => (
  <section className={cls('card', className)}>
    {(title || actions) && <header className="card-h"><h3>{title}</h3><div className="row gap">{actions}</div></header>}
    <div className={pad ? 'card-b' : ''}>{children}</div>
  </section>
);
export const Stat = ({ label, value, sub, tone }) => (
  <div className={cls('stat', tone)}><div className="stat-l">{label}</div><div className="stat-v">{value}</div>{sub && <div className="stat-s">{sub}</div>}</div>
);
export const Badge = ({ tone = 'grey', children }) => <span className={cls('badge', tone)}>{children}</span>;
export const Btn = ({ kind = 'primary', small, busy, children, ...p }) => <button className={cls('btn', kind, small && 'sm')} disabled={busy || p.disabled} {...p}>{busy ? '…' : children}</button>;
export const Empty = ({ children = 'Nothing here yet.' }) => <div className="empty">{children}</div>;
export const Loader = () => <div className="loader"><span /><span /><span /></div>;

export function State({ q, children, empty }) {
  if (q.loading && !q.data) return <Loader />;
  if (q.error) return <div className="error-box"><b>Couldn't load this section.</b> {q.error.message} <Btn kind="ghost" small onClick={q.reload}>Retry</Btn></div>;
  if (!q.data) return null;
  if (empty && Array.isArray(q.data) && !q.data.length) return <Empty>{empty}</Empty>;
  return <>{q.stale && <div className="stale">Showing saved data from {new Date(q.cachedAt).toLocaleTimeString()} — the server is unreachable. Saving changes will fail until it reconnects.</div>}{children(q.data)}</>;
}

export function Field({ label, children, hint, error }) {
  return <label className="field"><span>{label}</span>{children}{hint && <small>{hint}</small>}{error && <small className="err">{error}</small>}</label>;
}
export const Input = (p) => <input className="input" {...p} />;
export const Select = ({ options, placeholder, ...p }) => (
  <select className="input" {...p}>
    {placeholder !== undefined && <option value="">{placeholder}</option>}
    {options.map((o) => (typeof o === 'string' ? <option key={o} value={o}>{o}</option> : <option key={o.value} value={o.value}>{o.label}</option>))}
  </select>
);

export function Modal({ title, onClose, children, wide }) {
  useEffect(() => { const k = (e) => e.key === 'Escape' && onClose(); window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k); }, [onClose]);
  return (
    <div className="modal-bg" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={cls('modal', wide && 'wide')} role="dialog" aria-modal="true">
        <header className="card-h"><h3>{title}</h3><button className="x" onClick={onClose} aria-label="Close">×</button></header>
        <div className="card-b">{children}</div>
      </div>
    </div>
  );
}

export function Tabs({ tabs, value, onChange }) {
  return <div className="tabs" role="tablist">{tabs.map((t) => <button key={t.value} role="tab" aria-selected={value === t.value} className={cls('tab', value === t.value && 'on')} onClick={() => onChange(t.value)}>{t.label}{t.count !== undefined && <i>{t.count}</i>}</button>)}</div>;
}

export function Table({ columns, rows, empty = 'No records', onRow, max }) {
  const [sort, setSort] = useState(null);
  let data = rows || [];
  if (sort) { const c = columns.find((x) => x.key === sort.key); data = [...data].sort((a, b) => { const av = c.sortValue ? c.sortValue(a) : a[c.key]; const bv = c.sortValue ? c.sortValue(b) : b[c.key]; return (av > bv ? 1 : av < bv ? -1 : 0) * (sort.dir); }); }
  if (max) data = data.slice(0, max);
  if (!data.length) return <Empty>{empty}</Empty>;
  return (
    <div className="tbl-wrap"><table className="tbl">
      <thead><tr>{columns.map((c) => <th key={c.key} className={c.num ? 'num' : ''} onClick={() => c.sortable !== false && setSort((s) => ({ key: c.key, dir: s?.key === c.key ? -s.dir : 1 }))}>{c.label}{sort?.key === c.key ? (sort.dir > 0 ? ' ↑' : ' ↓') : ''}</th>)}</tr></thead>
      <tbody>{data.map((r, i) => <tr key={r.id || i} onClick={onRow ? () => onRow(r) : undefined} className={onRow ? 'click' : ''}>{columns.map((c) => <td key={c.key} className={c.num ? 'num' : ''}>{c.render ? c.render(r) : r[c.key]}</td>)}</tr>)}</tbody>
    </table></div>
  );
}

export const pctTone = (p) => (p >= 75 ? 'green' : p >= 65 ? 'amber' : 'red');
export const statusTone = { eligible: 'green', condonation: 'amber', detained: 'red', paid: 'green', partial: 'amber', unpaid: 'red', open: 'green', closed: 'grey', selected: 'green', rejected: 'red', shortlisted: 'blue', applied: 'grey', published: 'green', scheduled: 'blue', 'marks-entry': 'amber', verified: 'green', entered: 'blue', pending: 'grey', admitted: 'green', present: 'green', absent: 'red', leave: 'amber' };

// ---------- charts (dependency-free SVG) ----------
export function Bars({ data, label = 'label', value = 'value', format = (v) => v, height = 180, color = 'var(--brand)', max }) {
  if (!data?.length) return <Empty>No data</Empty>;
  const top = max || Math.max(...data.map((d) => d[value]), 1);
  return (
    <div className="bars" style={{ height }}>
      {data.map((d, i) => (
        <div key={i} className="bar-col" title={`${d[label]}: ${format(d[value])}`}>
          <div className="bar-v">{format(d[value])}</div>
          <div className="bar" style={{ height: `${Math.max(2, (d[value] / top) * (height - 44))}px`, background: d.color || color }} />
          <div className="bar-l">{d[label]}</div>
        </div>
      ))}
    </div>
  );
}

export function Line({ data, x = 'x', y = 'y', height = 160, format = (v) => v, min, max }) {
  if (!data?.length) return <Empty>No data</Empty>;
  const W = 600, H = height, P = 28;
  const ys = data.map((d) => d[y]);
  const lo = min ?? Math.min(...ys), hi = max ?? Math.max(...ys);
  const sx = (i) => P + (i * (W - 2 * P)) / Math.max(1, data.length - 1);
  const sy = (v) => H - P - ((v - lo) / Math.max(1e-9, hi - lo)) * (H - 2 * P);
  const path = data.map((d, i) => `${i ? 'L' : 'M'}${sx(i)},${sy(d[y])}`).join(' ');
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="line" role="img">
      <path d={`${path} L${sx(data.length - 1)},${H - P} L${sx(0)},${H - P} Z`} fill="var(--brand-soft)" />
      <path d={path} fill="none" stroke="var(--brand)" strokeWidth="2.5" />
      {data.map((d, i) => <g key={i}><circle cx={sx(i)} cy={sy(d[y])} r="3.5" fill="var(--brand)"><title>{`${d[x]}: ${format(d[y])}`}</title></circle><text x={sx(i)} y={H - 8} textAnchor="middle" className="axis">{String(d[x]).slice(5)}</text><text x={sx(i)} y={sy(d[y]) - 8} textAnchor="middle" className="axis">{format(d[y])}</text></g>)}
    </svg>
  );
}

export function Meter({ value, max = 100, tone }) {
  return <div className="meter"><div className={cls('meter-f', tone || pctTone(value))} style={{ width: `${Math.min(100, (value / max) * 100)}%` }} /></div>;
}

export class ErrorBoundary extends React.Component {
  constructor(p) { super(p); this.state = { err: null }; }
  static getDerivedStateFromError(err) { return { err }; }
  componentDidCatch(err, info) { console.error('UI error', err, info); }
  render() {
    if (this.state.err) return <div className="error-box"><b>This screen hit an unexpected error.</b> The rest of the app still works. <Btn small kind="ghost" onClick={() => this.setState({ err: null })}>Try again</Btn></div>;
    return this.props.children;
  }
}

export function printArea(id) {
  const el = document.getElementById(id);
  if (!el) return;
  const w = window.open('', '_blank', 'width=900,height=700');
  if (!w) { window.print(); return; } // popup blocked: fall back to printing the page
  w.document.write(`<html><head><title>Print</title><link rel="stylesheet" href="${document.querySelector('link[rel=stylesheet]')?.href || ''}"></head><body class="print">${el.outerHTML}<script>setTimeout(()=>{print();},400)</script></body></html>`);
  w.document.close();
}

// API client with timeout, one retry for reads, offline cache fallback and
// session-expiry handling. Every GET that succeeds is cached per user so the
// app keeps showing the last known data if the server or network is down.
const TIMEOUT_MS = 15000;
const listeners = new Set();
export const connection = { online: true, lastError: null };
const notify = () => listeners.forEach((fn) => fn({ ...connection }));
export const onConnectionChange = (fn) => { listeners.add(fn); return () => listeners.delete(fn); };

export const session = {
  get() { try { return JSON.parse(localStorage.getItem('stag:session') || 'null'); } catch { return null; } },
  set(s) { try { localStorage.setItem('stag:session', JSON.stringify(s)); } catch { /* storage full or blocked */ } },
  clear() { try { localStorage.removeItem('stag:session'); } catch { /* ignore */ } },
};

let onUnauthorized = () => {};
export const setUnauthorizedHandler = (fn) => { onUnauthorized = fn; };

const cacheKey = (url) => { const s = session.get(); return `stag:cache:${s?.tenant?.code}:${s?.user?.id}:${url}`; };
function readCache(url) { try { return JSON.parse(localStorage.getItem(cacheKey(url)) || 'null'); } catch { return null; } }
function writeCache(url, data) {
  try { localStorage.setItem(cacheKey(url), JSON.stringify({ at: Date.now(), data })); }
  catch { // quota exceeded: drop oldest cache entries and continue without caching
    try { Object.keys(localStorage).filter((k) => k.startsWith('stag:cache:')).slice(0, 20).forEach((k) => localStorage.removeItem(k)); } catch { /* ignore */ }
  }
}

export class ApiError extends Error {
  constructor(message, status, details) { super(message); this.status = status; this.details = details; }
}

async function raw(method, url, body) {
  const s = session.get();
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(url, {
      method,
      headers: { 'Content-Type': 'application/json', ...(s?.token ? { Authorization: `Bearer ${s.token}` } : {}) },
      body: body ? JSON.stringify(body) : undefined,
      signal: ctrl.signal,
    });
    const isJson = (res.headers.get('content-type') || '').includes('json');
    const data = isJson ? await res.json().catch(() => ({})) : await res.text();
    if (!connection.online) { connection.online = true; notify(); }
    if (res.status === 401 && s?.token && !url.includes('/auth/login')) { onUnauthorized(data.error); }
    if (!res.ok) throw new ApiError(data.error || `Request failed (${res.status})`, res.status, data.details);
    return data;
  } catch (e) {
    if (e instanceof ApiError) throw e;
    connection.online = false;
    connection.lastError = e.name === 'AbortError' ? 'The server took too long to respond' : 'Cannot reach the server';
    notify();
    throw new ApiError(connection.lastError, 0);
  } finally {
    clearTimeout(t);
  }
}

export async function get(url, { cache = true } = {}) {
  try {
    let data;
    try { data = await raw('GET', url); }
    catch (e) { if (e.status === 0 || e.status >= 500) { await new Promise((r) => setTimeout(r, 700)); data = await raw('GET', url); } else throw e; }
    if (cache) writeCache(url, data);
    return { data, stale: false };
  } catch (e) {
    const c = cache && (e.status === 0 || e.status >= 500) ? readCache(url) : null;
    if (c) return { data: c.data, stale: true, cachedAt: c.at };
    throw e;
  }
}

// Writes are never queued silently: if offline, the user is told and can retry.
export const post = (url, body) => raw('POST', url, body || {});
export const put = (url, body) => raw('PUT', url, body || {});
export const del = (url) => raw('DELETE', url);

export async function download(url, filename) {
  const s = session.get();
  const res = await fetch(url, { headers: { Authorization: `Bearer ${s?.token}` } });
  if (!res.ok) throw new ApiError('Download failed', res.status);
  const blob = await res.blob();
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

// Health ping so the banner clears itself when the server comes back
setInterval(() => { if (!connection.online) raw('GET', '/api/health').catch(() => {}); }, 15000);
window.addEventListener('online', () => raw('GET', '/api/health').catch(() => {}));
window.addEventListener('offline', () => { connection.online = false; connection.lastError = 'Your device is offline'; notify(); });

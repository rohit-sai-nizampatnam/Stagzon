// Per-tenant JSON document store with atomic writes, rolling backup and
// self-healing on corruption. Swap for MySQL (Hostinger) via the same API later.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { config } from './config.js';
import { seedTenant, TENANT_CATALOG } from './seed.js';

const stores = new Map(); // code -> { data, dirty, timer }
const events = []; // storage events surfaced in Admin > System health

function log(msg) {
  events.unshift({ at: new Date().toISOString(), msg });
  events.length = Math.min(events.length, 50);
  console.log('[db]', msg);
}
export const storageEvents = () => events;

const fileFor = (code) => path.join(config.dataDir, `${code.toLowerCase()}.json`);

export function ensureDataDir() {
  try {
    fs.mkdirSync(config.dataDir, { recursive: true });
    fs.accessSync(config.dataDir, fs.constants.W_OK);
    return true;
  } catch (e) {
    log(`Data folder not writable (${e.code}); running in memory-only mode. Changes are lost on restart.`);
    return false;
  }
}
let writable = true;

function tryRead(file) {
  if (!fs.existsSync(file)) return null;
  try {
    const parsed = JSON.parse(fs.readFileSync(file, 'utf8'));
    if (!parsed || !parsed.tenant || !Array.isArray(parsed.students)) throw new Error('schema check failed');
    return parsed;
  } catch (e) {
    log(`Could not read ${path.basename(file)}: ${e.message}`);
    return null;
  }
}

export function loadAll() {
  writable = ensureDataDir();
  for (const t of TENANT_CATALOG) {
    const file = fileFor(t.code);
    let data = writable ? tryRead(file) : null;
    if (!data && writable && fs.existsSync(file + '.bak')) {
      data = tryRead(file + '.bak');
      if (data) log(`Recovered ${t.code} from backup file.`);
    }
    if (!data) {
      data = seedTenant(t);
      log(`Initialised Qampus data for ${t.code}.`);
    }
    stores.set(t.code, { data, dirty: !fs.existsSync(file), timer: null });
    if (writable) flush(t.code);
  }
}

export function flush(code) {
  const s = stores.get(code);
  if (!s || !writable) return;
  clearTimeout(s.timer);
  s.timer = null;
  const file = fileFor(code);
  const tmp = file + '.tmp';
  try {
    fs.writeFileSync(tmp, JSON.stringify(s.data));
    if (fs.existsSync(file)) fs.copyFileSync(file, file + '.bak');
    fs.renameSync(tmp, file);
    s.dirty = false;
  } catch (e) {
    log(`Write failed for ${code}: ${e.message}. Data kept in memory and retried on next change.`);
  }
}

export function flushAll() {
  for (const code of stores.keys()) flush(code);
}

export function tenantExists(code) {
  return stores.has((code || '').toUpperCase());
}

export function db(code) {
  const s = stores.get((code || '').toUpperCase());
  if (!s) return null;
  return s.data;
}

// Mark tenant changed; writes are debounced (300 ms) to batch bursts.
export function save(code) {
  const s = stores.get(code);
  if (!s) return;
  s.dirty = true;
  if (!s.timer) s.timer = setTimeout(() => flush(code), 300);
}

export function resetTenant(code) {
  const t = TENANT_CATALOG.find((x) => x.code === code);
  stores.set(code, { data: seedTenant(t), dirty: true, timer: null });
  flush(code);
  log(`Qampus data for ${code} re-initialised by admin.`);
}

export function storageStatus() {
  return {
    mode: writable ? 'file' : 'memory-only',
    dataDir: config.dataDir,
    tenants: [...stores.entries()].map(([code, s]) => ({
      code,
      dirty: s.dirty,
      sizeKb: Math.round(Buffer.byteLength(JSON.stringify(s.data)) / 1024),
    })),
  };
}

export const uid = (p = '') => p + crypto.randomBytes(5).toString('hex');

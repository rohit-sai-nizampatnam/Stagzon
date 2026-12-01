import crypto from 'node:crypto';
import { HttpError, forbidden } from './router.js';
import { config } from './config.js';

export function hashPassword(password, salt = crypto.randomBytes(16).toString('hex')) {
  const hash = crypto.scryptSync(password, salt, 32).toString('hex');
  return { salt, hash };
}

export function verifyPassword(password, salt, hash) {
  const h = crypto.scryptSync(password, salt, 32);
  const expected = Buffer.from(hash, 'hex');
  return expected.length === h.length && crypto.timingSafeEqual(h, expected);
}

const b64 = (obj) => Buffer.from(JSON.stringify(obj)).toString('base64url');

export function signToken(payload, ttlSeconds = config.tokenTtl) {
  const header = b64({ alg: 'HS256', typ: 'JWT' });
  const body = b64({ ...payload, exp: Math.floor(Date.now() / 1000) + ttlSeconds });
  const sig = crypto.createHmac('sha256', config.jwtSecret).update(`${header}.${body}`).digest('base64url');
  return `${header}.${body}.${sig}`;
}

export function verifyToken(token) {
  const parts = (token || '').split('.');
  if (parts.length !== 3) throw new HttpError(401, 'Please sign in');
  const [h, b, s] = parts;
  const expected = crypto.createHmac('sha256', config.jwtSecret).update(`${h}.${b}`).digest('base64url');
  if (s.length !== expected.length || !crypto.timingSafeEqual(Buffer.from(s), Buffer.from(expected))) {
    throw new HttpError(401, 'Session is invalid, please sign in again');
  }
  const payload = JSON.parse(Buffer.from(b, 'base64url').toString());
  if (payload.exp < Date.now() / 1000) throw new HttpError(401, 'Session expired, please sign in again');
  return payload;
}

// Role groups used across modules
export const ROLES = ['admin', 'principal', 'hod', 'faculty', 'examcell', 'accounts', 'warden', 'tpo', 'student', 'parent'];
export const STAFF = ['admin', 'principal', 'hod', 'faculty', 'examcell', 'accounts', 'warden', 'tpo'];

export const allow = (...roles) => (ctx) => {
  if (!roles.flat().includes(ctx.user.role)) throw forbidden();
};

// Simple in-memory rate limiter (fallback protection against brute force)
const buckets = new Map();
export function rateLimit(key, max, windowMs) {
  const now = Date.now();
  const b = buckets.get(key) || { count: 0, reset: now + windowMs };
  if (now > b.reset) { b.count = 0; b.reset = now + windowMs; }
  b.count += 1;
  buckets.set(key, b);
  if (b.count > max) {
    const wait = Math.ceil((b.reset - now) / 1000);
    throw new HttpError(429, `Too many attempts. Try again in ${wait} seconds.`);
  }
}
export function clearRateLimit(key) { buckets.delete(key); }

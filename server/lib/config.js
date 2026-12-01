import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const ROOT = path.resolve(__dirname, '..', '..');

// Load .env if present (no dotenv dependency). Real env vars win.
const envFile = path.join(ROOT, '.env');
if (fs.existsSync(envFile)) {
  for (const line of fs.readFileSync(envFile, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m && process.env[m[1]] === undefined) process.env[m[1]] = m[2].replace(/^['"]|['"]$/g, '');
  }
}

const warnings = [];
let jwtSecret = process.env.JWT_SECRET;
if (!jwtSecret || jwtSecret.length < 16) {
  // Fallback: random secret per boot. Works, but users are signed out on every restart.
  jwtSecret = crypto.randomBytes(32).toString('hex');
  warnings.push('JWT_SECRET not set: using a random secret, sessions reset when the server restarts.');
}

export const config = {
  port: Number(process.env.PORT) || 3000,
  jwtSecret,
  tokenTtl: Number(process.env.TOKEN_TTL_SECONDS) || 8 * 3600,
  dataDir: process.env.DATA_DIR || path.join(ROOT, 'server', 'data'),
  clientDist: path.join(ROOT, 'client', 'dist'),
  corsOrigin: process.env.CORS_ORIGIN || '',
  demoMode: process.env.DEMO_MODE !== 'false',
  bedrock: {
    apiKey: process.env.AWS_BEARER_TOKEN_BEDROCK || '',
    region: process.env.AWS_REGION || 'us-east-1',
    modelId: process.env.BEDROCK_MODEL_ID || 'us.anthropic.claude-haiku-4-5-20251001-v1:0',
    timeoutMs: Number(process.env.BEDROCK_TIMEOUT_MS) || 15000,
  },
  warnings,
};

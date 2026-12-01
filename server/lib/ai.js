// "Ask Qampus" assistant: Amazon Bedrock Converse API with a rule-based fallback.
// Bedrock is called over HTTPS with a Bedrock API key (bearer token), so no AWS SDK
// is needed on Hostinger. If the key is missing, Bedrock errors, times out or the
// circuit breaker is open, the deterministic fallback answers from ERP data.
import { config } from './config.js';

const breaker = { failures: 0, openUntil: 0, lastError: null, lastOk: null };
export const aiStatus = () => ({
  provider: config.bedrock.apiKey ? 'bedrock' : 'fallback-only',
  modelId: config.bedrock.apiKey ? config.bedrock.modelId : null,
  region: config.bedrock.region,
  circuitOpen: Date.now() < breaker.openUntil,
  lastError: breaker.lastError,
  lastOk: breaker.lastOk,
});

const RETRYABLE = new Set([429, 500, 502, 503, 504]);

async function callBedrock(system, question) {
  const { apiKey, region, modelId, timeoutMs } = config.bedrock;
  const url = `https://bedrock-runtime.${region}.amazonaws.com/model/${encodeURIComponent(modelId)}/converse`;
  const body = JSON.stringify({
    system: [{ text: system }],
    messages: [{ role: 'user', content: [{ text: question }] }],
    inferenceConfig: { maxTokens: 600, temperature: 0.2 }, // always set maxTokens explicitly
  });
  for (let attempt = 1; attempt <= 2; attempt++) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeoutMs);
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
        body,
        signal: ctrl.signal,
      });
      if (!res.ok) {
        const text = await res.text();
        const err = new Error(`Bedrock ${res.status}: ${text.slice(0, 160)}`);
        err.status = res.status;
        if (RETRYABLE.has(res.status) && attempt === 1) { await new Promise((r) => setTimeout(r, 800)); continue; }
        throw err;
      }
      const json = await res.json();
      const out = json?.output?.message?.content?.map((c) => c.text).filter(Boolean).join('\n');
      if (!out) throw new Error('Bedrock returned an empty answer');
      return out;
    } catch (e) {
      if (e.name === 'AbortError') e.message = `Bedrock timed out after ${timeoutMs} ms`;
      if (attempt === 2 || !(e.name === 'AbortError' || RETRYABLE.has(e.status))) throw e;
    } finally {
      clearTimeout(timer);
    }
  }
  throw new Error('Bedrock unavailable');
}

// Structured generation: Bedrock must return JSON matching `shape`; any failure
// (no key, error, timeout, invalid JSON) falls back to the deterministic generator.
export async function generate({ task, input, shape, fallback }) {
  if (config.bedrock.apiKey && Date.now() >= breaker.openUntil) {
    const system = `You are the AI engine of Qampus, the ERP of Malla Reddy Vishwavidyapeeth, a health-sciences focused deemed university in Hyderabad, India. Task: ${task}. Reply with ONLY valid JSON, no markdown, matching this shape: ${shape}`;
    try {
      const text = await callBedrock(system, String(input).slice(0, 14000));
      const json = JSON.parse(text.replace(/^```(json)?|```$/gm, '').trim());
      breaker.failures = 0;
      breaker.lastOk = new Date().toISOString();
      return { ...json, source: 'bedrock' };
    } catch (e) {
      breaker.failures += 1;
      breaker.lastError = `${new Date().toISOString()} ${e.message}`;
      if (breaker.failures >= 3) breaker.openUntil = Date.now() + 2 * 60 * 1000;
    }
  }
  return { ...fallback(), source: 'fallback' };
}

export async function ask({ question, facts, role, fallback }) {
  const canUseBedrock = config.bedrock.apiKey && Date.now() >= breaker.openUntil;
  if (canUseBedrock) {
    const system = [
      'You are "Ask Qampus", the assistant inside Qampus, the ERP of Malla Reddy Vishwavidyapeeth (Deemed to be University), Hyderabad.',
      `The signed-in user is a ${role}. Answer ONLY from the ERP facts below; if a fact is missing say what to check in the ERP.`,
      'Be brief (under 120 words), use ₹ for money, and never invent marks, dues or dates.',
      'ERP facts (JSON):',
      JSON.stringify(facts).slice(0, 12000),
    ].join('\n');
    try {
      const answer = await callBedrock(system, question);
      breaker.failures = 0;
      breaker.lastOk = new Date().toISOString();
      return { answer, source: 'bedrock', model: config.bedrock.modelId };
    } catch (e) {
      breaker.failures += 1;
      breaker.lastError = `${new Date().toISOString()} ${e.message}`;
      if (breaker.failures >= 3) breaker.openUntil = Date.now() + 2 * 60 * 1000;
      console.warn('[ai] Bedrock failed, using fallback:', e.message);
    }
  }
  return { answer: fallback(question), source: 'fallback', note: config.bedrock.apiKey ? 'Bedrock unavailable — answered from ERP rules' : 'Bedrock not configured — answered from ERP rules' };
}

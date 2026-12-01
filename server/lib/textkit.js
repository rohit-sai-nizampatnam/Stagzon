// Deterministic NLP fallbacks used when Bedrock is not available:
// extractive summary, keyword extraction, cloze quizzes, flashcards, retrieval Q&A.
const STOP = new Set('a an the and or but if then else of to in on for with by from as at is are was were be been being this that these those it its into than which who whom what when where why how can will shall may might must do does did not no yes we you they he she i our your their his her also such each other more most some any all very just only about over under between both there here using used use'.split(' '));

export const sentences = (text) =>
  String(text || '').replace(/\s+/g, ' ').split(/(?<=[.!?])\s+(?=[A-Z0-9])/).map((s) => s.trim()).filter((s) => s.length > 25 && s.length < 400);

const words = (s) => s.toLowerCase().match(/[a-z][a-z0-9-]{2,}/g) || [];

export function keywords(text, n = 12) {
  const freq = new Map();
  for (const w of words(text)) if (!STOP.has(w)) freq.set(w, (freq.get(w) || 0) + 1);
  // prefer multi-occurrence, longer terms
  return [...freq.entries()].sort((a, b) => b[1] * Math.log(b[0].length) - a[1] * Math.log(a[0].length)).slice(0, n).map(([w]) => w);
}

export function summarize(text, n = 5) {
  const sents = sentences(text);
  if (!sents.length) return [];
  const kw = new Set(keywords(text, 25));
  const scored = sents.map((s, i) => ({ s, i, score: words(s).filter((w) => kw.has(w)).length / Math.sqrt(words(s).length + 1) + (i === 0 ? 0.5 : 0) }));
  return scored.sort((a, b) => b.score - a.score).slice(0, n).sort((a, b) => a.i - b.i).map((x) => x.s);
}

export function quiz(text, n = 5) {
  const kw = keywords(text, 20);
  const out = [];
  const used = new Set();
  for (const s of summarize(text, 12)) {
    const term = kw.find((k) => new RegExp(`\\b${k}\\b`, 'i').test(s) && !used.has(k));
    if (!term) continue;
    used.add(term);
    const distractors = kw.filter((k) => k !== term).sort(() => 0.5 - Math.random()).slice(0, 3);
    if (distractors.length < 3) continue;
    const options = [term, ...distractors].sort();
    out.push({ question: s.replace(new RegExp(`\\b${term}\\b`, 'i'), '_____'), options, answer: options.indexOf(term), explanation: s });
    if (out.length >= n) break;
  }
  return out;
}

export function flashcards(text, n = 8) {
  const kw = keywords(text, n * 2);
  const sents = sentences(text);
  const cards = [];
  for (const k of kw) {
    const s = sents.find((x) => new RegExp(`\\b${k}\\b`, 'i').test(x));
    if (s) cards.push({ front: k.charAt(0).toUpperCase() + k.slice(1), back: s });
    if (cards.length >= n) break;
  }
  return cards;
}

export function retrieve(text, question, n = 3) {
  const q = new Set(words(question).filter((w) => !STOP.has(w)));
  if (!q.size) return [];
  return sentences(text).map((s) => ({ s, score: words(s).filter((w) => q.has(w)).length })).filter((x) => x.score > 0).sort((a, b) => b.score - a.score).slice(0, n).map((x) => x.s);
}

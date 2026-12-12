import { NOT_APPLICABLE, fieldValue, standardFields } from "./fields";
import { daysBetween } from "./query";
import type { PartRow, QuizItem } from "./types";

/** On-device Learn progress. Versioned so a format change can migrate instead of resetting a streak. */
export interface LearnProgress {
  v: 1;
  /** Part id → date learned (YYYY-MM-DD). */
  learned: Record<string, string>;
  xp: number;
  streak: number;
  best: number;
  lastDay?: string;
  /** Part id → the user's own "what would I build with it" idea. */
  ideas: Record<string, string>;
}

export const EMPTY_PROGRESS: LearnProgress = { v: 1, learned: {}, xp: 0, streak: 0, best: 0, ideas: {} };

export const XP_PER_CARD = 10;
export const XP_PER_CORRECT = 5;
export const XP_PER_IDEA = 5;
export const XP_PER_LEVEL = 100;

/** Accept only a well-formed saved progress object; anything else starts fresh. */
export function readProgress(raw: unknown): LearnProgress {
  if (!raw || typeof raw !== "object") return { ...EMPTY_PROGRESS, learned: {}, ideas: {} };
  const p = raw as Partial<LearnProgress>;
  if (p.v !== 1) return { ...EMPTY_PROGRESS, learned: {}, ideas: {} };
  const num = (n: unknown) => (typeof n === "number" && Number.isFinite(n) && n >= 0 ? Math.floor(n) : 0);
  const rec = (o: unknown) => {
    const out: Record<string, string> = {};
    if (o && typeof o === "object") for (const [k, val] of Object.entries(o)) if (typeof val === "string") out[k] = val;
    return out;
  };
  return {
    v: 1,
    learned: rec(p.learned),
    xp: num(p.xp),
    streak: num(p.streak),
    best: num(p.best),
    lastDay: typeof p.lastDay === "string" ? p.lastDay : undefined,
    ideas: rec(p.ideas)
  };
}

/**
 * Unlearned parts first: new ones from the watch before go-to parts, each newest first.
 * Then learned parts, oldest learned first, for review.
 */
export function deckOrder(rows: readonly PartRow[], progress: LearnProgress): PartRow[] {
  const day = (r: PartRow) => r.ann ?? r.seen;
  const rank = (r: PartRow) => (r.o === "watch" ? 0 : 1);
  const fresh = rows.filter((r) => !progress.learned[r.id]).sort((a, b) => rank(a) - rank(b) || (day(b) < day(a) ? -1 : day(b) > day(a) ? 1 : a.id.localeCompare(b.id)));
  const review = rows.filter((r) => progress.learned[r.id]).sort((a, b) => progress.learned[a.id].localeCompare(progress.learned[b.id]) || a.id.localeCompare(b.id));
  return [...fresh, ...review];
}

/** Small deterministic PRNG (mulberry32) so a card's option order is stable per part and day. */
function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

export interface QuizQuestion {
  question: string;
  options: string[];
  answerIndex: number;
}

export function buildQuiz(items: readonly QuizItem[] | undefined, seed: string): QuizQuestion[] {
  return (items ?? []).map(([question, answer, w1, w2], i) => {
    const r = rng(hash(`${seed}#${i}`));
    const options = [answer, w1, w2];
    for (let j = options.length - 1; j > 0; j--) {
      const k = Math.floor(r() * (j + 1));
      [options[j], options[k]] = [options[k], options[j]];
    }
    return { question, options, answerIndex: options.indexOf(answer) };
  });
}

const norm = (v: string) => v.toLowerCase().replace(/\s+/g, "");

/**
 * Quiz items made from the standard fields: "What's the X of this part?", with the
 * right value from the row and two wrong values taken from other parts in the same
 * group. Every answer is the row's own recorded value, so nothing is invented.
 * Deterministic per part.
 */
export function autoQuiz(row: PartRow, rows: readonly PartRow[]): QuizItem[] {
  const peers = rows.filter((r) => r.grp === row.grp && r.id !== row.id);
  const fields = standardFields(row.grp);
  const start = fields.length ? hash(row.id) % fields.length : 0;
  const out: QuizItem[] = [];
  for (let n = 0; n < fields.length && out.length < 3; n++) {
    const f = fields[(start + n) % fields.length];
    const answer = fieldValue(row, f.k);
    if (!answer || answer === NOT_APPLICABLE) continue;
    const seen = new Set([norm(answer)]);
    const wrong: string[] = [];
    for (const p of peers) {
      const v = fieldValue(p, f.k);
      if (!v || v === NOT_APPLICABLE || seen.has(norm(v))) continue;
      seen.add(norm(v));
      wrong.push(v);
    }
    if (wrong.length < 2) continue;
    const r = rng(hash(`${row.id}:${f.k}`));
    const w1 = wrong.splice(Math.floor(r() * wrong.length), 1)[0];
    const w2 = wrong[Math.floor(r() * wrong.length)];
    out.push([`What's the ${f.label.toLowerCase()} of the ${row.mpn}?`, answer, w1, w2]);
  }
  return out;
}

/** Up to 3 questions: the row's own hand-written ones first, then ones made from its standard fields. */
export function quizFor(row: PartRow, rows: readonly PartRow[]): QuizItem[] {
  return [...(row.q ?? []), ...autoQuiz(row, rows)].slice(0, 3);
}

/**
 * Finish a card: award XP, mark it learned and move the daily streak.
 * Reviewing an already-learned card earns XP for correct answers only.
 */
export function completeCard(p: LearnProgress, partId: string, correct: number, today: string, idea?: string): LearnProgress {
  const firstTime = !p.learned[partId];
  const trimmed = idea?.trim();
  const newIdea = !!trimmed && trimmed !== p.ideas[partId];
  const xp = p.xp + (firstTime ? XP_PER_CARD : 0) + Math.max(0, correct) * XP_PER_CORRECT + (newIdea && !p.ideas[partId] ? XP_PER_IDEA : 0);
  let streak = p.streak;
  if (p.lastDay !== today) {
    streak = p.lastDay && daysBetween(p.lastDay, today) === 1 ? p.streak + 1 : 1;
  } else if (streak === 0) streak = 1;
  return {
    ...p,
    learned: firstTime ? { ...p.learned, [partId]: today } : p.learned,
    ideas: trimmed ? { ...p.ideas, [partId]: trimmed } : p.ideas,
    xp,
    streak,
    best: Math.max(p.best, streak),
    lastDay: today
  };
}

/** Streak as it stands today: it lapses if the last card was before yesterday. */
export function currentStreak(p: LearnProgress, today: string): number {
  if (!p.lastDay) return 0;
  return daysBetween(p.lastDay, today) <= 1 ? p.streak : 0;
}

export function level(xp: number): { level: number; into: number; need: number } {
  return { level: Math.floor(xp / XP_PER_LEVEL) + 1, into: xp % XP_PER_LEVEL, need: XP_PER_LEVEL };
}

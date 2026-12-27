// The file format shared by the app, the agent and the validator.
// content/  is written only by the agent.   progress/ is written only by the app.
import { z } from 'zod';

const isRealDate = (s: string) => {
  const d = new Date(`${s}T12:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
};
export const DateStr = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine(isRealDate, 'not a real calendar date');
const Id = z.string().regex(/^[a-z0-9][a-z0-9._-]*$/, 'use lowercase letters, digits, dots and dashes').max(80);
const Url = z.string().regex(/^https:\/\/\S+$/, 'must be an https link').max(500);
const Line = z.string().trim().min(1).max(600);

const Weekday = z.number().int().min(0).max(6);
/** A study area, chosen by the plan. `days` are its usual weekdays, 0 = Sunday. */
export const Track = z.strictObject({ id: Id, name: Line, days: z.array(Weekday).max(7).default([]) });
export const Link = z.strictObject({ title: Line, url: Url });

export const Session = z.strictObject({
  id: Id,
  track: Id,
  title: Line,
  topic: Id,
  minutes: z.number().int().min(10).max(300),
  steps: z.array(Line).min(1).max(10),
  problems: z.array(Link).max(6).default([]),
  resources: z.array(Link).max(6).default([]),
  /** A short written question. The answer is marked by the agent. */
  question: Line.optional(),
});
export const Day = z.strictObject({ date: DateStr, sessions: z.array(Session).max(4) });

export const Phase = z.strictObject({
  id: Id,
  weeks: Line,
  start: DateStr,
  end: DateStr,
  title: Line,
  exercise: Line,
  /** What to cover in each study area, by track id. */
  focus: z.record(Id, Line),
});
export const CheckIn = z.strictObject({
  id: Id,
  date: DateStr,
  title: Line,
  items: z.array(z.strictObject({ id: Id, text: Line })).min(1).max(12),
});
export const Plan = z.strictObject({
  schemaVersion: z.literal(1),
  title: Line,
  goal: Line,
  start: DateStr,
  end: DateStr,
  weeklyHours: z.number().min(1).max(40),
  tracks: z.array(Track).min(1).max(6),
  /** Display names for topic ids that do not read well on their own. */
  topicNames: z.record(Id, Line).default({}),
  phases: z.array(Phase).min(1).max(20),
  checkIns: z.array(CheckIn).max(20),
  howToStudy: z.array(Line).max(10),
  resources: z.array(Link).max(30),
});

export const Card = z
  .strictObject({
    id: Id,
    topic: Id,
    availableFrom: DateStr,
    question: Line,
    choices: z.array(Line).min(2).max(5),
    answer: z.number().int().min(0),
    explanation: Line,
  })
  .refine((c) => c.answer < c.choices.length, 'answer must be the index of a choice')
  .refine((c) => new Set(c.choices).size === c.choices.length, 'choices must differ');
export const Quiz = z.strictObject({ id: Id, cards: z.array(Card).min(1).max(60) });

export const Review = z.strictObject({
  id: Id,
  kind: z.enum(['update', 'weekly', 'monthly', 'checkin']),
  date: DateStr,
  title: Line,
  summary: z.string().trim().min(1).max(1500),
  goingWell: z.array(Line).max(6),
  weak: z.array(Line).max(6),
  changed: z.array(Line).max(10),
  marks: z.array(z.strictObject({ sessionId: Id, score: z.number().int().min(1).max(5), comment: Line })).max(20).default([]),
  /** Bigger changes that the learner accepts or rejects in the app. */
  proposals: z.array(z.strictObject({ id: Id, title: Line, reason: Line })).max(5).default([]),
});

const base = { id: Id, at: z.iso.datetime() };
const Event = z.discriminatedUnion('kind', [
  z.object({
    ...base,
    kind: z.literal('session'),
    sessionId: Id,
    track: Id,
    topic: Id,
    title: z.string(),
    minutes: z.number().int().min(0).max(1440),
    difficulty: z.enum(['too-easy', 'right', 'too-hard']),
    confidence: z.number().int().min(1).max(5),
    note: z.string(),
    answer: z.string(),
    problems: z.array(z.object({ title: z.string(), url: z.string(), result: z.enum(['solved', 'stuck', 'skipped']) })),
  }),
  z.object({ ...base, kind: z.literal('quiz'), cardId: Id, topic: Id, correct: z.boolean() }),
  z.object({ ...base, kind: z.literal('redo'), title: z.string(), url: z.string(), result: z.enum(['solved', 'stuck']) }),
  z.object({ ...base, kind: z.literal('move'), sessionId: Id, to: DateStr }),
  z.object({ ...base, kind: z.literal('decision'), proposalId: Id, accepted: z.boolean() }),
  z.object({ ...base, kind: z.literal('check'), checkInId: Id, itemId: Id, done: z.boolean() }),
  z.object({ ...base, kind: z.literal('usual-days'), days: z.record(Id, z.array(Weekday)) }),
]);
/** Version 1.0 stored each track's days in a field of its own, named in camelCase. */
const upgrade = (e: unknown) => {
  const old = e as Record<string, unknown> | null;
  if (typeof old !== 'object' || old?.kind !== 'usual-days' || old.days) return e;
  const days = Object.entries(old).filter(([, v]) => Array.isArray(v)).map(([k, v]) => [k.replace(/[A-Z]/g, (l) => `-${l.toLowerCase()}`), v]);
  return { id: old.id, at: old.at, kind: old.kind, days: Object.fromEntries(days) };
};
export const ProgressEvent = z.preprocess(upgrade, Event);
export const ProgressFile = z.object({ schemaVersion: z.literal(1), date: DateStr, events: z.array(ProgressEvent) });

export type Track = z.infer<typeof Track>;
export type Link = z.infer<typeof Link>;
export type Session = z.infer<typeof Session>;
export type Day = z.infer<typeof Day>;
export type Phase = z.infer<typeof Phase>;
export type CheckIn = z.infer<typeof CheckIn>;
export type Plan = z.infer<typeof Plan>;
export type Card = z.infer<typeof Card>;
export type Review = z.infer<typeof Review>;
export type ProgressEvent = z.infer<typeof ProgressEvent>;
export type ProgressFile = z.infer<typeof ProgressFile>;
export type EventOf<K extends ProgressEvent['kind']> = Extract<ProgressEvent, { kind: K }>;

export type Content = { plan: Plan; days: Day[]; cards: Card[]; reviews: Review[] };

/** Validates a whole content folder at once, given as path -> file text. */
export function parseContent(files: Record<string, string>): { content?: Content; errors: string[] } {
  const errors: string[] = [];
  let plan: Plan | undefined;
  const days: Day[] = [];
  const cards: Card[] = [];
  const reviews: Review[] = [];

  const read = <T>(path: string, schema: z.ZodType<T>): T | undefined => {
    let raw: unknown;
    try {
      raw = JSON.parse(files[path]);
    } catch (e) {
      errors.push(`${path}: not valid JSON (${(e as Error).message})`);
      return undefined;
    }
    const r = schema.safeParse(raw);
    if (r.success) return r.data;
    for (const i of r.error.issues) errors.push(`${path}: ${i.path.join('.') || '(file)'}: ${i.message}`);
    return undefined;
  };
  const name = (path: string) => path.split('/').pop()!.replace(/\.json$/, '');

  for (const path of Object.keys(files).sort()) {
    if (path === 'content/plan.json') plan = read(path, Plan);
    else if (/^content\/days\/[^/]+\.json$/.test(path)) {
      const d = read(path, Day);
      if (d && d.date !== name(path)) errors.push(`${path}: date ${d.date} does not match the file name`);
      if (d) days.push(d);
    } else if (/^content\/quizzes\/[^/]+\.json$/.test(path)) {
      const q = read(path, Quiz);
      if (q && q.id !== name(path)) errors.push(`${path}: id ${q.id} does not match the file name`);
      if (q) cards.push(...q.cards);
    } else if (/^content\/reviews\/[^/]+\.json$/.test(path)) {
      const r = read(path, Review);
      if (r && r.id !== name(path)) errors.push(`${path}: id ${r.id} does not match the file name`);
      if (r) reviews.push(r);
    } else errors.push(`${path}: unexpected file`);
  }
  if (!files['content/plan.json']) errors.push('content/plan.json: missing');

  const unique = (what: string, ids: string[]) => {
    const seen = new Set<string>();
    for (const id of ids) {
      if (seen.has(id)) errors.push(`duplicate ${what} id: ${id}`);
      seen.add(id);
    }
  };
  unique('session', days.flatMap((d) => d.sessions.map((s) => s.id)));
  unique('card', cards.map((c) => c.id));
  unique('proposal', reviews.flatMap((r) => r.proposals.map((p) => p.id)));

  if (plan) {
    unique('track', plan.tracks.map((t) => t.id));
    const tracks = new Set(plan.tracks.map((t) => t.id));
    for (const s of days.flatMap((d) => d.sessions)) if (!tracks.has(s.track)) errors.push(`session ${s.id}: track ${s.track} is not in plan.json`);
    for (const p of plan.phases) for (const t of Object.keys(p.focus)) if (!tracks.has(t)) errors.push(`phase ${p.id}: track ${t} is not in plan.json`);
  }
  if (errors.length || !plan) return { errors };
  return { content: { plan, days, cards, reviews }, errors };
}

/** Splits a one-file plan (path -> file content) into the files of a content folder. Accepts an export from the app too. */
export function readPlanFile(text: string): { files: Record<string, string>; errors: string[] } {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return { files: {}, errors: ['This file is not valid JSON.'] };
  }
  const isMap = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
  const map = isMap(raw) && isMap(raw.content) ? raw.content : raw;
  if (!isMap(map) || !map['content/plan.json']) return { files: {}, errors: ['This file does not contain a learning plan.'] };
  const files = Object.fromEntries(Object.entries(map).map(([path, v]) => [path, JSON.stringify(v)]));
  return { files, errors: parseContent(files).errors };
}

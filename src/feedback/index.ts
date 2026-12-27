import { addDays, localDate, weekStart } from '../dates';
import type { Card, Content, Day, EventOf, Plan, ProgressEvent, Session } from '../schema';

const of = <K extends ProgressEvent['kind']>(events: ProgressEvent[], kind: K) =>
  (events.filter((e) => e.kind === kind) as EventOf<K>[]).sort((a, b) => a.at.localeCompare(b.at));
export const eventDate = (e: ProgressEvent) => localDate(new Date(e.at));

// ---------- schedule ----------
export type Planned = { session: Session; date: string; originalDate: string };

/** The planned sessions, with the learner's own moves applied. */
export function schedule(days: Day[], events: ProgressEvent[]): Planned[] {
  const moves = new Map(of(events, 'move').map((m) => [m.sessionId, m.to]));
  return days
    .flatMap((d) => d.sessions.map((session) => ({ session, originalDate: d.date, date: moves.get(session.id) ?? d.date })))
    .sort((a, b) => a.date.localeCompare(b.date));
}
export const doneSessions = (events: ProgressEvent[]) => new Map(of(events, 'session').map((e) => [e.sessionId, e]));

// ---------- spaced review ----------
/** Days until the next review after 1, 2, 3... correct answers in a row. */
export const LADDER = [3, 7, 14, 30];
export const NEW_CARDS_PER_DAY = 8;
export type CardState = { due: string; streak: number };

export function cardStates(events: ProgressEvent[]): Map<string, CardState> {
  const states = new Map<string, CardState>();
  for (const e of of(events, 'quiz')) {
    const streak = e.correct ? (states.get(e.cardId)?.streak ?? 0) + 1 : 0;
    const wait = e.correct ? LADDER[Math.min(streak, LADDER.length) - 1] : 1;
    states.set(e.cardId, { streak, due: addDays(eventDate(e), wait) });
  }
  return states;
}
export function dueCards(cards: Card[], events: ProgressEvent[], today: string): Card[] {
  const states = cardStates(events);
  const firstSeen = new Map<string, string>();
  for (const e of of(events, 'quiz')) if (!firstSeen.has(e.cardId)) firstSeen.set(e.cardId, eventDate(e));
  const newToday = [...firstSeen.values()].filter((d) => d === today).length;
  const old = cards.filter((c) => states.has(c.id) && states.get(c.id)!.due <= today);
  const fresh = cards
    .filter((c) => !states.has(c.id) && c.availableFrom <= today)
    .sort((a, b) => a.availableFrom.localeCompare(b.availableFrom));
  return [...old, ...fresh.slice(0, Math.max(0, NEW_CARDS_PER_DAY - newToday))];
}

/** A problem marked "stuck" comes back three days later, until it is solved. */
export type Redo = { title: string; url: string; due: string };
export function redoQueue(events: ProgressEvent[]): Redo[] {
  const attempts = events
    .flatMap((e) => {
      if (e.kind === 'redo') return [{ title: e.title, url: e.url, result: e.result as string, at: e.at, date: eventDate(e) }];
      if (e.kind === 'session') return e.problems.map((p) => ({ ...p, result: p.result as string, at: e.at, date: eventDate(e) }));
      return [];
    })
    .sort((a, b) => a.at.localeCompare(b.at));
  const open = new Map<string, Redo>();
  for (const a of attempts) {
    if (a.result === 'stuck') open.set(a.url, { title: a.title, url: a.url, due: addDays(a.date, 3) });
    else if (a.result === 'solved') open.delete(a.url);
  }
  return [...open.values()].sort((a, b) => a.due.localeCompare(b.due));
}

// ---------- streak and stats ----------
/** Counts planned days in a row with at least one session done. Rest days are ignored and today only ever adds. */
export function streak(planned: Planned[], events: ProgressEvent[], today: string): number {
  const done = doneSessions(events);
  const byDate = new Map<string, boolean>();
  for (const p of planned) if (p.date <= today) byDate.set(p.date, (byDate.get(p.date) ?? false) || done.has(p.session.id));
  let n = 0;
  for (const date of [...byDate.keys()].sort().reverse()) {
    if (byDate.get(date)) n++;
    else if (date !== today) break;
  }
  return n;
}
export type WeekHours = { start: string; hours: number };
export function hoursByWeek(events: ProgressEvent[], today: string, weeks = 6): WeekHours[] {
  const current = weekStart(today);
  return Array.from({ length: weeks }, (_, i) => {
    const start = addDays(current, -7 * (weeks - 1 - i));
    const end = addDays(start, 6);
    const minutes = [...doneSessions(events).values()] // the latest entry wins when a session is edited
      .filter((e) => eventDate(e) >= start && eventDate(e) <= end)
      .reduce((sum, e) => sum + e.minutes, 0);
    return { start, hours: Math.round((minutes / 60) * 10) / 10 };
  });
}
export type TopicStat = { topic: string; track?: string; confidence?: number; quizRight: number; quizTotal: number };
/** Weakest first: latest self-rating per topic, with quiz results beside it. */
export function topicStats(events: ProgressEvent[]): TopicStat[] {
  const stats = new Map<string, TopicStat>();
  const get = (topic: string) => {
    if (!stats.has(topic)) stats.set(topic, { topic, quizRight: 0, quizTotal: 0 });
    return stats.get(topic)!;
  };
  for (const e of of(events, 'session')) Object.assign(get(e.topic), { confidence: e.confidence, track: e.track });
  for (const e of of(events, 'quiz')) {
    const s = get(e.topic);
    s.quizTotal++;
    if (e.correct) s.quizRight++;
  }
  const strength = (s: TopicStat) => {
    const parts = [s.confidence ? s.confidence / 5 : null, s.quizTotal ? s.quizRight / s.quizTotal : null].filter((x) => x !== null);
    return parts.reduce((a, b) => a + b, 0) / parts.length;
  };
  return [...stats.values()].sort((a, b) => strength(a) - strength(b));
}

export const checkedItems = (events: ProgressEvent[]) =>
  new Map(of(events, 'check').map((e) => [`${e.checkInId}/${e.itemId}`, e.done]));
export const decisions = (events: ProgressEvent[]) => new Map(of(events, 'decision').map((e) => [e.proposalId, e.accepted]));
/** Weekdays per track id: the learner's latest choice, or the plan's own. */
export const usualDays = (plan: Plan, events: ProgressEvent[]): Record<string, number[]> => {
  const chosen = of(events, 'usual-days').at(-1)?.days ?? {};
  return Object.fromEntries(plan.tracks.map((t) => [t.id, chosen[t.id] ?? t.days]));
};
export const phaseOn = (content: Content, date: string) =>
  content.plan.phases.find((p) => p.start <= date && date <= p.end) ??
  (date < content.plan.start ? content.plan.phases[0] : content.plan.phases.at(-1)!);
export const topicName = (plan: Plan, topic: string) => {
  const t = topic.replace(/[-_.]+/g, ' ');
  return plan.topicNames[topic] ?? t[0].toUpperCase() + t.slice(1);
};

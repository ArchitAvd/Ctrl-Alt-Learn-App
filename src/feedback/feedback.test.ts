import type { Card, Day, Plan, ProgressEvent } from '../schema';
import { cardStates, dueCards, hoursByWeek, NEW_CARDS_PER_DAY, redoQueue, schedule, streak, topicName, topicStats, usualDays } from '.';

let n = 0;
const at = (date: string, h = 12) => new Date(`${date}T${String(h).padStart(2, '0')}:00:00`).toISOString();
const quiz = (cardId: string, date: string, correct: boolean): ProgressEvent => ({ id: `e${n++}`, kind: 'quiz', at: at(date), cardId, topic: 'chords', correct });
const done = (sessionId: string, date: string, extra: object = {}): ProgressEvent =>
  ({ id: `e${n++}`, kind: 'session', at: at(date), sessionId, track: 'a', topic: 'chords', title: 't', minutes: 60, difficulty: 'right', confidence: 3, note: '', answer: '', problems: [], ...extra }) as ProgressEvent;
const card = (id: string, availableFrom = '2027-01-04'): Card => ({ id, topic: 'chords', availableFrom, question: 'q', choices: ['a', 'b'], answer: 0, explanation: 'x' });
const day = (date: string, id = date): Day => ({ date, sessions: [{ id, track: 'a', title: 't', topic: 'chords', minutes: 60, steps: ['s'], problems: [], resources: [] }] });

describe('quiz review', () => {
  test('correct answers wait 3, 7, 14, 30 and then stay at 30 days', () => {
    const events: ProgressEvent[] = [];
    let date = '2027-01-04';
    const dues = ['2027-01-07', '2027-01-14', '2027-01-28', '2027-02-27', '2027-03-29'];
    for (const due of dues) {
      events.push(quiz('c', date, true));
      expect(cardStates(events).get('c')!.due).toBe(due);
      date = due;
    }
  });
  test('a miss returns the next day and restarts the ladder', () => {
    const events = [quiz('c', '2027-01-04', true), quiz('c', '2027-01-07', false)];
    expect(cardStates(events).get('c')).toEqual({ streak: 0, due: '2027-01-08' });
    expect(dueCards([card('c')], events, '2027-01-07')).toHaveLength(0);
    expect(dueCards([card('c')], events, '2027-01-08')).toHaveLength(1);
    events.push(quiz('c', '2027-01-08', true));
    expect(cardStates(events).get('c')!.due).toBe('2027-01-11');
  });
  test('new cards wait for their date and are limited per day', () => {
    const cards = Array.from({ length: 12 }, (_, i) => card(`c${i}`)).concat(card('later', '2027-02-01'));
    expect(dueCards(cards, [], '2027-01-04')).toHaveLength(NEW_CARDS_PER_DAY);
    const three = ['c0', 'c1', 'c2'].map((c) => quiz(c, '2027-01-04', true));
    expect(dueCards(cards, three, '2027-01-04')).toHaveLength(NEW_CARDS_PER_DAY - 3);
  });
});

test('a stuck problem returns in 3 days until solved', () => {
  const p = { title: 'Exercise 1', url: 'https://x/exercise-1' };
  const events = [done('s', '2027-01-04', { problems: [{ ...p, result: 'stuck' }] })];
  expect(redoQueue(events)).toEqual([{ ...p, due: '2027-01-07' }]);
  events.push({ id: 'r1', kind: 'redo', at: at('2027-01-07'), ...p, result: 'stuck' });
  expect(redoQueue(events)[0].due).toBe('2027-01-10');
  events.push({ id: 'r2', kind: 'redo', at: at('2027-01-10'), ...p, result: 'solved' });
  expect(redoQueue(events)).toEqual([]);
});

describe('streak', () => {
  const days = ['2027-01-04', '2027-01-06', '2027-01-07', '2027-01-08'].map((d) => day(d));
  test('rest days do not break it, and an unfinished today does not either', () => {
    const events = [done('2027-01-04', '2027-01-04'), done('2027-01-06', '2027-01-06')];
    expect(streak(schedule(days, events), events, '2027-01-07')).toBe(2);
  });
  test('a missed planned day breaks it', () => {
    const events = [done('2027-01-04', '2027-01-04'), done('2027-01-07', '2027-01-07')];
    expect(streak(schedule(days, events), events, '2027-01-07')).toBe(1);
  });
  test('moving a session ahead keeps it', () => {
    const events: ProgressEvent[] = [done('2027-01-04', '2027-01-04'), { id: 'm', kind: 'move', at: at('2027-01-06'), sessionId: '2027-01-06', to: '2027-01-09' }];
    expect(streak(schedule(days, events), events, '2027-01-07')).toBe(1);
  });
});

test('hours are grouped Monday to Sunday', () => {
  const events = [done('a', '2027-01-10'), done('b', '2027-01-11', { minutes: 90 })];
  expect(hoursByWeek(events, '2027-01-12', 2)).toEqual([{ start: '2027-01-04', hours: 1 }, { start: '2027-01-11', hours: 1.5 }]);
});

test('weakest topics come first', () => {
  const events = [done('a', '2027-01-04', { topic: 'scales', confidence: 5 }), done('b', '2027-01-05', { topic: 'chords', confidence: 2 }), quiz('c', '2027-01-05', false)];
  expect(topicStats(events).map((t) => t.topic)).toEqual(['chords', 'scales']);
});

test('usual days and topic names come from the plan until the learner changes them', () => {
  const plan = { tracks: [{ id: 'a', name: 'A', days: [1] }, { id: 'b', name: 'B', days: [6] }], topicNames: { abc: 'ABC' } } as unknown as Plan;
  expect(usualDays(plan, [])).toEqual({ a: [1], b: [6] });
  expect(usualDays(plan, [{ id: 'u', at: at('2027-01-04'), kind: 'usual-days', days: { a: [2], gone: [3] } }])).toEqual({ a: [2], b: [6] });
  expect([topicName(plan, 'abc'), topicName(plan, 'open-chords')]).toEqual(['ABC', 'Open chords']);
});

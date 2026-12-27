import type { Content, ProgressEvent } from '../schema';
import { planReminders } from './plan';

// Monday, Wednesday and Saturday of one week.
const content = {
  days: ['2030-01-07', '2030-01-09', '2030-01-12'].map((date) => ({ date, sessions: [{ id: date, track: 'a', title: `Session ${date}`, topic: 't', minutes: 60, steps: ['s'], problems: [], resources: [] }] })),
} as unknown as Content;
const times = { weekdayTime: '20:00', weekendTime: '10:00' };

test('one reminder per study day, at the weekday or weekend time', () => {
  const r = planReminders(content, [], times, new Date(2030, 0, 7, 9));
  expect(r.map((x) => x.at)).toEqual([new Date(2030, 0, 7, 20), new Date(2030, 0, 9, 20), new Date(2030, 0, 12, 10)]);
});
test('no reminder for finished work or a time that has passed', () => {
  const done = { id: 'a', kind: 'session', at: new Date(2030, 0, 7, 10).toISOString(), sessionId: '2030-01-07', track: 'a', topic: 't', title: '', minutes: 60, difficulty: 'right', confidence: 3, note: '', answer: '', problems: [] } as ProgressEvent;
  expect(planReminders(content, [done], times, new Date(2030, 0, 7, 11))[0].at.getDate()).toBe(9);
  expect(planReminders(content, [], times, new Date(2030, 0, 7, 21))[0].at.getDate()).toBe(9);
});
test('a stuck problem gets a reminder on a rest day', () => {
  const redo = { id: 'b', kind: 'redo', at: new Date(2030, 0, 7, 11).toISOString(), title: 'Exercise 1', url: 'https://x', result: 'stuck' } as ProgressEvent;
  const r = planReminders(content, [redo], times, new Date(2030, 0, 9, 21));
  expect(r[0]).toMatchObject({ title: 'Redo: Exercise 1', at: new Date(2030, 0, 10, 20) });
});

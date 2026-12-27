import { addDays, localDate, weekday } from '../dates';
import { doneSessions, redoQueue, schedule } from '../feedback';
import type { Content, ProgressEvent } from '../schema';

export type Reminder = { at: Date; title: string; body: string };
/** One reminder per day that has unfinished work, for the next two weeks. */
export function planReminders(content: Content, events: ProgressEvent[], times: { weekdayTime: string; weekendTime: string }, now: Date): Reminder[] {
  const done = doneSessions(events);
  const open = schedule(content.days, events).filter((p) => !done.has(p.session.id));
  const redo = redoQueue(events);
  const today = localDate(now);
  const out: Reminder[] = [];
  for (let i = 0; i < 14; i++) {
    const date = addDays(today, i);
    const [h, m] = (weekday(date) % 6 === 0 ? times.weekendTime : times.weekdayTime).split(':').map(Number);
    const [y, mo, d] = date.split('-').map(Number);
    const at = new Date(y, mo - 1, d, h, m);
    if (at <= now) continue;
    const sessions = open.filter((p) => p.date === date).map((p) => p.session);
    const due = redo.filter((r) => r.due === date || (i === 0 && r.due < date));
    if (sessions.length)
      out.push({ at, title: sessions[0].title, body: `${sessions.reduce((n, s) => n + s.minutes, 0)} minutes planned${due.length ? `, plus ${due.length} to redo` : ''}.` });
    else if (due.length) out.push({ at, title: `Redo: ${due[0].title}`, body: due.length > 1 ? `${due.length} problems are ready for another try.` : 'It is ready for another try.' });
  }
  return out;
}

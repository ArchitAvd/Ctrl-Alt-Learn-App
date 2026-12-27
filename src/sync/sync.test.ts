import type { ProgressEvent } from '../schema';
import { github, SyncError, toBase64, type Remote } from './github';
import { sync, type StoredFile, type SyncStore } from './sync';

const ev = (id: string): ProgressEvent => ({ id, kind: 'quiz', at: '2027-01-04T10:00:00.000Z', cardId: 'c', topic: 't', correct: true });
const plan = (title = 'P') =>
  JSON.stringify({ schemaVersion: 1, title, goal: 'g', start: '2027-01-04', end: '2027-01-31', weeklyHours: 5, tracks: [{ id: 'a', name: 'A' }], checkIns: [], howToStudy: [], resources: [],
    phases: [{ id: 'p1', weeks: '1–2', start: '2027-01-04', end: '2027-01-17', title: 't', exercise: 'e', focus: { a: 'f' } }] });
const review = JSON.stringify({ id: 'r1', kind: 'update', date: '2027-01-06', title: 'Good start', summary: 's', goingWell: [], weak: [], changed: [] });

class FakeRemote implements Remote {
  files = new Map<string, string>();
  writes = 0;
  beforeWrite?: () => void;
  sha = (t: string) => `sha:${t}`;
  async list() { return [...this.files].map(([path, t]) => ({ path, sha: this.sha(t) })); }
  async read(sha: string) { return sha.slice(4); }
  async write(path: string, text: string, _m: string, sha?: string) {
    this.beforeWrite?.();
    this.beforeWrite = undefined;
    const now = this.files.get(path);
    if ((now === undefined ? undefined : this.sha(now)) !== sha) throw new SyncError('conflict', 'c');
    this.files.set(path, text);
    this.writes++;
    return this.sha(text);
  }
}
class MemStore implements SyncStore {
  files: StoredFile[] = [];
  known = new Map<string, string>();
  ev = new Map<string, ProgressEvent[]>();
  dirt = new Map<string, number>();
  add(date: string, e: ProgressEvent) { this.ev.set(date, [...(this.ev.get(date) ?? []), e]); this.dirt.set(date, (this.dirt.get(date) ?? 0) + 1); }
  async content() { return this.files; }
  async replaceContent(f: StoredFile[]) { this.files = f; }
  async knownProgress() { return this.known; }
  async setKnownProgress(p: string, s: string) { this.known.set(p, s); }
  async events(d: string) { return this.ev.get(d) ?? []; }
  async mergeEvents(d: string, es: ProgressEvent[]) { const have = this.ev.get(d) ?? []; this.ev.set(d, [...have, ...es.filter((e) => !have.some((h) => h.id === e.id))]); }
  async dirty() { return [...this.dirt].map(([date, gen]) => ({ date, gen })); }
  async clearDirty(d: string, gen: number) { if (this.dirt.get(d) === gen) this.dirt.delete(d); }
}
const D = '2027-01-04';
const P = `progress/${D}.json`;
const ids = (text: string) => JSON.parse(text).events.map((e: ProgressEvent) => e.id).sort();
const file = (...e: ProgressEvent[]) => JSON.stringify({ schemaVersion: 1, date: D, events: e });

test('sends new progress once', async () => {
  const r = new FakeRemote(), s = new MemStore();
  s.add(D, ev('a'));
  expect((await sync(r, s)).sent).toBe(1);
  expect((await sync(r, s)).sent).toBe(0);
  expect(ids(r.files.get(P)!)).toEqual(['a']);
});
test('a reinstalled app gets its history back', async () => {
  const r = new FakeRemote(), s = new MemStore();
  r.files.set(P, file(ev('old')));
  s.add(D, ev('new'));
  await sync(r, s);
  expect(ids(r.files.get(P)!)).toEqual(['new', 'old']);
});
test('a conflicting write is merged and retried', async () => {
  const r = new FakeRemote(), s = new MemStore();
  s.add(D, ev('mine'));
  r.beforeWrite = () => r.files.set(P, file(ev('theirs')));
  await sync(r, s);
  expect(ids(r.files.get(P)!)).toEqual(['mine', 'theirs']);
});
test('an event logged during the upload stays queued', async () => {
  const r = new FakeRemote(), s = new MemStore();
  s.add(D, ev('a'));
  r.beforeWrite = () => s.add(D, ev('b'));
  await sync(r, s);
  expect(await s.dirty()).toHaveLength(1);
  await sync(r, s);
  expect(ids(r.files.get(P)!)).toEqual(['a', 'b']);
});
test('unreadable remote progress is never overwritten', async () => {
  const r = new FakeRemote(), s = new MemStore();
  r.files.set(P, '{"nope":1}');
  s.add(D, ev('a'));
  await expect(sync(r, s)).rejects.toThrow('left alone');
  expect(r.writes).toBe(0);
});
test('valid content is stored, and broken content keeps the last good version', async () => {
  const r = new FakeRemote(), s = new MemStore();
  r.files.set('content/plan.json', plan());
  r.files.set('content/reviews/r1.json', review);
  expect(await sync(r, s)).toMatchObject({ contentUpdated: true, newReviews: ['Good start'] });
  const good = s.files;
  r.files.set('content/plan.json', plan('Changed'));
  r.files.set('content/days/2027-01-05.json', '{"date":"2027-01-06","sessions":[]}');
  const bad = await sync(r, s);
  expect(bad.contentErrors.join()).toContain('does not match the file name');
  expect(s.files).toBe(good);
});

describe('GitHub client', () => {
  const reply = (status: number, body: unknown = {}, headers = {}) => (async () => new Response(JSON.stringify(body), { status, headers })) as unknown as typeof fetch;
  test('encodes text as UTF-8 base64', () => {
    for (const t of ['', 'a', 'ab', 'abc', 'Étude – 学习 🚀']) expect(toBase64(t)).toBe(Buffer.from(t, 'utf8').toString('base64'));
  });
  test('an empty repository has no files', async () => expect(await github('a/b', 't', reply(409)).list()).toEqual([]));
  test.each([[401, 'auth'], [403, 'auth'], [404, 'not-found'], [500, 'other']])('status %i is %s', async (status, kind) =>
    expect(github('a/b', 't', reply(status)).list()).rejects.toMatchObject({ kind }));
  test('no network is reported as offline', async () =>
    expect(github('a/b', 't', (async () => { throw new TypeError('x'); }) as unknown as typeof fetch).list()).rejects.toMatchObject({ kind: 'offline' }));
});

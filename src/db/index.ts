import { openDatabaseAsync, type SQLiteDatabase } from 'expo-sqlite';
import { eventDate } from '../feedback';
import { ProgressEvent } from '../schema';
import type { StoredFile, SyncStore } from '../sync/sync';

let opening: Promise<SQLiteDatabase> | undefined;
export const db = () =>
  (opening ??= open().catch((e) => {
    opening = undefined;
    throw e;
  }));

async function open() {
  const d = await openDatabaseAsync('coach.db');
  await d.execAsync('PRAGMA journal_mode = WAL;');
  const { user_version } = (await d.getFirstAsync<{ user_version: number }>('PRAGMA user_version'))!;
  // Version 2 only replaced a plan that used to ship with the app.
  if (user_version < 1) {
    await d.withTransactionAsync(async () => {
      await d.execAsync(`
        CREATE TABLE content (path TEXT PRIMARY KEY, sha TEXT NOT NULL, json TEXT NOT NULL);
        CREATE TABLE events (id TEXT PRIMARY KEY, date TEXT NOT NULL, at TEXT NOT NULL, json TEXT NOT NULL);
        CREATE INDEX events_date ON events (date);
        CREATE TABLE known (path TEXT PRIMARY KEY, sha TEXT NOT NULL);
        CREATE TABLE dirty (date TEXT PRIMARY KEY, gen INTEGER NOT NULL);
        CREATE TABLE kv (key TEXT PRIMARY KEY, value TEXT NOT NULL);
        PRAGMA user_version = 2;`);
    });
  }
  return d;
}

// One write at a time, so transactions never overlap on the shared connection.
let last: Promise<unknown> = Promise.resolve();
function write<T>(fn: (d: SQLiteDatabase) => Promise<T>): Promise<T> {
  const run = last.then(async () => {
    const d = await db();
    let out!: T;
    await d.withTransactionAsync(async () => {
      out = await fn(d);
    });
    return out;
  });
  last = run.catch(() => undefined);
  return run;
}

const parse = (rows: { json: string }[]) =>
  rows.flatMap((r) => {
    const e = ProgressEvent.safeParse(JSON.parse(r.json));
    return e.success ? [e.data] : [];
  });

export const allEvents = async () => parse(await (await db()).getAllAsync<{ json: string }>('SELECT json FROM events ORDER BY at'));
export const addEvent = (e: ProgressEvent) =>
  write(async (d) => {
    const date = eventDate(e);
    await d.runAsync('INSERT INTO events VALUES (?, ?, ?, ?)', e.id, date, e.at, JSON.stringify(e));
    await d.runAsync('INSERT INTO dirty VALUES (?, 1) ON CONFLICT (date) DO UPDATE SET gen = gen + 1', date);
  });
export const getKv = async (key: string) =>
  (await (await db()).getFirstAsync<{ value: string }>('SELECT value FROM kv WHERE key = ?', key))?.value;
export const setKv = (key: string, value: string | null) =>
  write(async (d) => {
    if (value === null) await d.runAsync('DELETE FROM kv WHERE key = ?', key);
    else await d.runAsync('INSERT OR REPLACE INTO kv VALUES (?, ?)', key, value);
  });
/** After switching repositories, everything must be read and sent again. */
export const resetSyncState = () =>
  write(async (d) => {
    await d.execAsync("DELETE FROM known; UPDATE content SET sha = 'local';");
    await d.runAsync('INSERT INTO dirty SELECT DISTINCT date, 1 FROM events WHERE true ON CONFLICT (date) DO UPDATE SET gen = gen + 1');
  });

export const store: SyncStore = {
  content: async () => (await db()).getAllAsync<StoredFile>('SELECT path, sha, json FROM content'),
  replaceContent: (files) =>
    write(async (d) => {
      await d.runAsync('DELETE FROM content');
      for (const f of files) await d.runAsync('INSERT INTO content VALUES (?, ?, ?)', f.path, f.sha, f.json);
    }),
  knownProgress: async () =>
    new Map((await (await db()).getAllAsync<{ path: string; sha: string }>('SELECT path, sha FROM known')).map((r) => [r.path, r.sha])),
  setKnownProgress: (path, sha) => write(async (d) => void (await d.runAsync('INSERT OR REPLACE INTO known VALUES (?, ?)', path, sha))),
  events: async (date) => parse(await (await db()).getAllAsync<{ json: string }>('SELECT json FROM events WHERE date = ? ORDER BY at', date)),
  mergeEvents: (date, events) =>
    write(async (d) => {
      for (const e of events) await d.runAsync('INSERT OR IGNORE INTO events VALUES (?, ?, ?, ?)', e.id, date, e.at, JSON.stringify(e));
    }),
  dirty: async () => (await db()).getAllAsync<{ date: string; gen: number }>('SELECT date, gen FROM dirty ORDER BY date'),
  clearDirty: (date, gen) => write(async (d) => void (await d.runAsync('DELETE FROM dirty WHERE date = ? AND gen = ?', date, gen))),
};

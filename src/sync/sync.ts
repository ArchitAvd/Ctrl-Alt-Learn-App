import { parseContent, ProgressFile, type ProgressEvent } from '../schema';
import { SyncError, type Remote } from './github';

export type StoredFile = { path: string; sha: string; json: string };
/** What sync needs from local storage; SQLite in the app, memory in tests. */
export interface SyncStore {
  content(): Promise<StoredFile[]>;
  /** Replaces all content in one transaction. */
  replaceContent(files: StoredFile[]): Promise<void>;
  /** The version of each progress file this phone last read or wrote. */
  knownProgress(): Promise<Map<string, string>>;
  setKnownProgress(path: string, sha: string): Promise<void>;
  events(date: string): Promise<ProgressEvent[]>;
  /** Adds events that are missing, matched by id. */
  mergeEvents(date: string, events: ProgressEvent[]): Promise<void>;
  /** Dates with unsent events, and a counter that grows with each new event. */
  dirty(): Promise<{ date: string; gen: number }[]>;
  /** Forgets a date only if nothing was added since `gen`. */
  clearDirty(date: string, gen: number): Promise<void>;
}
export type SyncResult = { sent: number; newReviews: string[]; contentUpdated: boolean; contentErrors: string[] };

const progressPath = (date: string) => `progress/${date}.json`;
const dateOf = (path: string) => /^progress\/(\d{4}-\d{2}-\d{2})\.json$/.exec(path)?.[1];

export async function sync(remote: Remote, store: SyncStore): Promise<SyncResult> {
  const tree = await remote.list();
  const shas = new Map(tree.map((f) => [f.path, f.sha]));

  // 1. Bring back progress this phone has not seen, for example after a reinstall.
  const pull = async (path: string, sha: string) => {
    const parsed = ProgressFile.safeParse(JSON.parse(await remote.read(sha)));
    // Never overwrite a file we cannot read: stop instead of losing history.
    if (!parsed.success) throw new SyncError('other', `${path} on GitHub is not readable, so it was left alone.`);
    await store.mergeEvents(dateOf(path)!, parsed.data.events);
    await store.setKnownProgress(path, sha);
  };
  const known = await store.knownProgress();
  for (const { path, sha } of tree) if (dateOf(path) && known.get(path) !== sha) await pull(path, sha);

  // 2. Send each day that has something new.
  let sent = 0;
  for (const { date } of await store.dirty()) {
    const path = progressPath(date);
    for (let attempt = 1; ; attempt++) {
      const gen = (await store.dirty()).find((d) => d.date === date)?.gen;
      if (gen === undefined) break;
      const events = await store.events(date);
      const text = JSON.stringify({ schemaVersion: 1, date, events } satisfies ProgressFile, null, 2) + '\n';
      try {
        const sha = await remote.write(path, text, `progress: ${date}`, shas.get(path));
        await store.setKnownProgress(path, sha);
        await store.clearDirty(date, gen);
        sent++;
        break;
      } catch (e) {
        if (!(e instanceof SyncError) || e.kind !== 'conflict' || attempt >= 3) throw e;
        const now = (await remote.list()).find((f) => f.path === path);
        if (now) {
          shas.set(path, now.sha);
          await pull(path, now.sha);
        } else shas.delete(path);
      }
    }
  }

  // 3. Take new content, but only if the whole set is valid; otherwise keep the last good version.
  const wanted = tree.filter((f) => f.path.startsWith('content/') && f.path.endsWith('.json'));
  const result: SyncResult = { sent, newReviews: [], contentUpdated: false, contentErrors: [] };
  if (!wanted.length) return result;
  const local = new Map((await store.content()).map((f) => [f.path, f]));
  const same = wanted.length === local.size && wanted.every((f) => local.get(f.path)?.sha === f.sha);
  if (same) return result;
  const files: StoredFile[] = await Promise.all(
    wanted.map(async ({ path, sha }) => {
      const have = local.get(path);
      return have?.sha === sha ? have : { path, sha, json: await remote.read(sha) };
    }),
  );
  const parsed = parseContent(Object.fromEntries(files.map((f) => [f.path, f.json])));
  if (!parsed.content) return { ...result, contentErrors: parsed.errors };
  await store.replaceContent(files);
  result.contentUpdated = true;
  result.newReviews = files
    .filter((f) => f.path.startsWith('content/reviews/') && !local.has(f.path))
    .map((f) => (JSON.parse(f.json) as { title: string }).title);
  return result;
}

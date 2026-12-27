import { store } from '../db';
import { loadSettings, loadToken, saveStatus, type SyncStatus } from '../settings';
import { github, SyncError } from './github';
import { sync, type SyncResult } from './sync';

export type RunResult = { status: SyncStatus; result?: SyncResult } | null;
let running: Promise<RunResult> | undefined;
/** Syncs once. Overlapping calls share the same run. Returns null when sync is not set up. */
export const runSync = (): Promise<RunResult> => (running ??= run().finally(() => (running = undefined)));

async function run(): Promise<RunResult> {
  const [{ repo }, token] = await Promise.all([loadSettings(), loadToken()]);
  if (!repo || !token) return null;
  try {
    const result = await sync(github(repo, token), store);
    const status: SyncStatus = { at: new Date().toISOString(), contentErrors: result.contentErrors.slice(0, 5) };
    await saveStatus(status);
    return { status, result };
  } catch (e) {
    const status: SyncStatus = { at: new Date().toISOString(), error: e instanceof SyncError ? e.message : 'Sync failed unexpectedly.' };
    await saveStatus(status);
    return { status };
  }
}

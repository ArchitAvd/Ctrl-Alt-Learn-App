import * as BackgroundTask from 'expo-background-task';
import * as TaskManager from 'expo-task-manager';
import { allEvents, store } from '../db';
import { announceReview, refreshReminders } from '../notifications';
import { parseContent } from '../schema';
import { loadSettings } from '../settings';
import { runSync } from './run';

const TASK = 'coach-sync';
// Best effort: Android decides when this runs. Opening the app always syncs.
TaskManager.defineTask(TASK, async () => {
  const run = await runSync();
  if (run?.result?.contentUpdated) {
    const { content } = parseContent(Object.fromEntries((await store.content()).map((f) => [f.path, f.json])));
    if (content) await refreshReminders(content, await allEvents(), await loadSettings());
    const title = run.result.newReviews.at(-1);
    if (title) await announceReview(title);
  }
  return run?.status.error ? BackgroundTask.BackgroundTaskResult.Failed : BackgroundTask.BackgroundTaskResult.Success;
});
export const registerBackgroundSync = () => BackgroundTask.registerTaskAsync(TASK, { minimumInterval: 6 * 60 }).catch(() => undefined);

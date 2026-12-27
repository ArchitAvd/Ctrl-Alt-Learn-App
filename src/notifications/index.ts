import * as Notifications from 'expo-notifications';
import type { Content, ProgressEvent } from '../schema';
import type { Settings } from '../settings';
import { planReminders } from './plan';

const CHANNEL = 'study';
Notifications.setNotificationHandler({
  handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: false, shouldSetBadge: false }),
});
const channel = () => Notifications.setNotificationChannelAsync(CHANNEL, { name: 'Study reminders', importance: Notifications.AndroidImportance.DEFAULT });

export async function askPermission(): Promise<boolean> {
  await channel();
  const now = await Notifications.getPermissionsAsync();
  return now.granted || (now.canAskAgain && (await Notifications.requestPermissionsAsync()).granted);
}
export const hasPermission = async () => (await Notifications.getPermissionsAsync()).granted;

let last: Promise<unknown> = Promise.resolve();
/** Replaces every scheduled reminder with a fresh set. Calls run one after another. */
export function refreshReminders(content: Content, events: ProgressEvent[], settings: Settings): Promise<void> {
  const run = last.then(async () => {
    await Notifications.cancelAllScheduledNotificationsAsync();
    if (!settings.reminders || !(await hasPermission())) return;
    await channel();
    for (const r of planReminders(content, events, settings, new Date()))
      await Notifications.scheduleNotificationAsync({
        content: { title: r.title, body: r.body },
        trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: r.at, channelId: CHANNEL },
      });
  });
  last = run.catch(() => undefined);
  return run;
}
export async function announceReview(title: string) {
  if (await hasPermission())
    await Notifications.scheduleNotificationAsync({ content: { title: 'New note from your coach', body: title }, trigger: { channelId: CHANNEL } });
}

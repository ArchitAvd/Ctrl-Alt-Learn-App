import * as SecureStore from 'expo-secure-store';
import { getKv, setKv } from './db';

export type Settings = { repo: string; reminders: boolean; weekdayTime: string; weekendTime: string; };
export const DEFAULTS: Settings = { repo: '', reminders: true, weekdayTime: '20:00', weekendTime: '10:00' };
export const loadSettings = async (): Promise<Settings> => ({ ...DEFAULTS, ...JSON.parse((await getKv('settings')) ?? '{}') });
export const saveSettings = (s: Settings) => setKv('settings', JSON.stringify(s));

// The token lives only in Android's secure storage: never in the database, an export or a log.
const TOKEN = 'github-token';
export const loadToken = () => SecureStore.getItemAsync(TOKEN);
export const saveToken = (t: string) => SecureStore.setItemAsync(TOKEN, t);
export const deleteToken = () => SecureStore.deleteItemAsync(TOKEN);

export type SyncStatus = { at?: string; error?: string; contentErrors?: string[] };
export const loadStatus = async (): Promise<SyncStatus> => JSON.parse((await getKv('sync-status')) ?? '{}');
export const saveStatus = (s: SyncStatus) => setKv('sync-status', JSON.stringify(s));

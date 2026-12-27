import * as Crypto from 'expo-crypto';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type PropsWithChildren } from 'react';
import { AppState } from 'react-native';
import { localDate } from '../dates';
import { addEvent, allEvents, store } from '../db';
import { doneSessions, schedule, type Planned } from '../feedback';
import { askPermission, refreshReminders } from '../notifications';
import { parseContent, type Content, type ProgressEvent } from '../schema';
import { DEFAULTS, loadSettings, loadStatus, loadToken, saveSettings, type Settings, type SyncStatus } from '../settings';
import { registerBackgroundSync } from '../sync/background';
import { runSync } from '../sync/run';

type NewEvent = ProgressEvent extends infer E ? (E extends ProgressEvent ? Omit<E, 'id' | 'at'> : never) : never;
type Coach = {
  today: string;
  /** Missing until a plan is synced or imported. */
  content?: Content;
  /** Why a stored plan could not be used. */
  planError?: string;
  events: ProgressEvent[];
  planned: Planned[];
  done: ReturnType<typeof doneSessions>;
  settings: Settings;
  connected: boolean;
  status: SyncStatus;
  syncing: boolean;
  log(e: NewEvent): Promise<void>;
  update(s: Partial<Settings>): Promise<void>;
  syncNow(): Promise<void>;
  reload(): Promise<void>;
};
const Ctx = createContext<Coach | null>(null);
/** For screens that also work before there is a plan. */
export const useSetup = () => useContext(Ctx)!;
/** For screens behind the setup screen, where a plan is always present. */
export const useCoach = () => useContext(Ctx) as Coach & { content: Content };

export function CoachProvider({ children, loading, failed }: PropsWithChildren<{ loading: React.ReactNode; failed(message: string): React.ReactNode }>) {
  const [ready, setReady] = useState(false);
  const [content, setContent] = useState<Content>();
  const [planError, setPlanError] = useState<string>();
  const [events, setEvents] = useState<ProgressEvent[]>([]);
  const [settings, setSettings] = useState<Settings>(DEFAULTS);
  const [connected, setConnected] = useState(false);
  const [status, setStatus] = useState<SyncStatus>({});
  const [syncing, setSyncing] = useState(false);
  const [today, setToday] = useState(localDate);
  const [error, setError] = useState('');
  const lastSync = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  const reload = useCallback(async () => {
    const [files, evs, st, status, token] = await Promise.all([store.content(), allEvents(), loadSettings(), loadStatus(), loadToken()]);
    const parsed = files.length ? parseContent(Object.fromEntries(files.map((f) => [f.path, f.json]))) : undefined;
    setContent(parsed?.content);
    setPlanError(parsed?.errors[0]);
    setEvents(evs);
    setSettings(st);
    setStatus(status);
    setConnected(Boolean(token && st.repo));
    setReady(true);
  }, []);

  const syncNow = useCallback(async () => {
    lastSync.current = Date.now();
    setSyncing(true);
    try {
      await runSync();
      await reload();
    } finally {
      setSyncing(false);
    }
  }, [reload]);

  useEffect(() => {
    (async () => {
      await reload();
      if ((await loadSettings()).reminders) await askPermission();
      await registerBackgroundSync();
      await syncNow();
    })().catch((e) => setError(String((e as Error)?.message ?? e)));
    const sub = AppState.addEventListener('change', (s) => {
      if (s !== 'active') return;
      setToday(localDate());
      if (Date.now() - lastSync.current > 60_000) syncNow().catch(() => undefined);
    });
    const tick = setInterval(() => setToday(localDate()), 60_000);
    return () => {
      sub.remove();
      clearInterval(tick);
      clearTimeout(timer.current);
    };
  }, [reload, syncNow]);

  useEffect(() => {
    if (content) refreshReminders(content, events, settings).catch(() => undefined);
  }, [content, events, settings, today]);

  const log = useCallback(
    async (e: NewEvent) => {
      const event = { ...e, id: Crypto.randomUUID(), at: new Date().toISOString() } as ProgressEvent;
      await addEvent(event);
      setEvents((all) => [...all, event]);
      clearTimeout(timer.current);
      timer.current = setTimeout(() => syncNow().catch(() => undefined), 5000);
    },
    [syncNow],
  );
  const update = useCallback(
    async (s: Partial<Settings>) => {
      const next = { ...settings, ...s };
      setSettings(next);
      await saveSettings(next);
    },
    [settings],
  );

  const value = useMemo(
    () => ready && { today, content, planError, events, planned: schedule(content?.days ?? [], events), done: doneSessions(events), settings, connected, status, syncing, log, update, syncNow, reload },
    [ready, today, content, planError, events, settings, connected, status, syncing, log, update, syncNow, reload],
  );
  if (!value) return error ? failed(error) : loading;
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

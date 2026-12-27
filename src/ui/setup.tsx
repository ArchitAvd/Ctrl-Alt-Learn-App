import { File } from 'expo-file-system';
import { useState } from 'react';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { resetSyncState, store } from '../db';
import { readPlanFile } from '../schema';
import { deleteToken, saveToken } from '../settings';
import { useSetup } from '../state';
import { REPO_PATTERN } from '../sync/github';
import { Button, Input, Panel, Screen, Section, T, useTheme } from '.';

/** Shown until the app has a plan. The app ships without one. */
export function Setup() {
  const c = useTheme();
  const { top } = useSafeAreaInsets();
  const { planError } = useSetup();
  return (
    <Screen>
      <View style={{ gap: 4, paddingTop: top }}>
        <T kind="title">Add your learning plan</T>
        <T muted>Sync it from a private GitHub repository, or import a plan file from this phone.</T>
      </View>
      {planError && <Panel><T color={c.bad}>{`The plan saved on this phone cannot be read by this version of the app. Sync or import it again; your progress is kept. ${planError}`}</T></Panel>}
      <Section title="Sync with your coach"><ConnectPanel /></Section>
      <Section title="Import a plan file"><ImportPanel /></Section>
    </Screen>
  );
}

export function ConnectPanel() {
  const c = useTheme();
  const { settings, update, connected, status, syncing, syncNow, reload, content } = useSetup();
  const [repo, setRepo] = useState(settings.repo);
  const [token, setToken] = useState('');
  const [message, setMessage] = useState('');

  const connect = async () => {
    const name = repo.trim().replace(/^https:\/\/github\.com\//, '').replace(/(\.git)?\/?$/, '');
    if (!REPO_PATTERN.test(name)) return setMessage('Enter the repository as owner/name.');
    if (!token.trim() && !connected) return setMessage('Paste the access token too.');
    setMessage('');
    if (token.trim()) await saveToken(token.trim());
    if (name !== settings.repo) await resetSyncState();
    await update({ repo: name });
    setToken('');
    await syncNow();
  };
  const disconnect = async () => {
    await deleteToken();
    await reload();
  };

  return (
    <Panel>
      <T>{connected ? `Connected to ${settings.repo}.` : 'Connect the private GitHub repository that your coach reads and updates.'}</T>
      {status.at && <T kind="small" muted>{`Last tried ${new Date(status.at).toLocaleString()}`}</T>}
      {status.error && <T color={c.bad}>{status.error}</T>}
      {!!status.contentErrors?.length && (
        <T color={c.bad}>{`The plan in the repository has a mistake${content ? ', so the app kept the previous version' : ''}. ${status.contentErrors[0]}`}</T>
      )}
      {connected && !content && !syncing && status.at && !status.error && !status.contentErrors?.length && <T color={c.bad}>This repository has no content/plan.json yet.</T>}
      <Input label="Repository" placeholder="owner/learning-data" autoCapitalize="none" autoCorrect={false} value={repo} onChangeText={setRepo} />
      <Input label="Access token" hint="A fine-grained token for this repository only, with Contents set to read and write. It stays in this phone's secure storage."
        placeholder={connected ? 'Saved. Paste a new one to replace it.' : ''} secureTextEntry autoCapitalize="none" autoCorrect={false} autoComplete="off" value={token} onChangeText={setToken} />
      {!!message && <T color={c.bad}>{message}</T>}
      <Button title={syncing ? 'Syncing…' : connected ? 'Save and sync' : 'Connect'} disabled={syncing} onPress={connect} />
      {connected && <Button title="Remove token from this phone" kind="plain" onPress={disconnect} />}
    </Panel>
  );
}

export function ImportPanel() {
  const c = useTheme();
  const { content, reload } = useSetup();
  const [errors, setErrors] = useState<string[]>([]);
  const pick = async () => {
    setErrors([]);
    try {
      const picked = await File.pickFileAsync({ mimeTypes: ['application/json', 'text/plain', 'application/octet-stream'] });
      if (picked.canceled) return;
      const plan = readPlanFile(await picked.result.text());
      if (plan.errors.length) return setErrors(plan.errors.slice(0, 5));
      await store.replaceContent(Object.entries(plan.files).map(([path, json]) => ({ path, sha: 'local', json })));
      await reload();
    } catch {
      setErrors(['The file could not be read.']);
    }
  };
  return (
    <Panel>
      <T>{content ? 'Replaces the plan on this phone. Your progress is kept.' : 'Choose a JSON file. It stays on this phone.'}</T>
      {errors.map((e) => <T key={e} color={c.bad}>{e}</T>)}
      <Button kind="plain" title="Choose a file" onPress={pick} />
    </Panel>
  );
}

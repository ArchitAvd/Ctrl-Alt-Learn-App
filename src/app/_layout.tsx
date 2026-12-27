import { DarkTheme, Stack, ThemeProvider } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { ActivityIndicator, View } from 'react-native';
import { CoachProvider, useSetup } from '../state';
import { T, useTheme } from '../ui';
import { Setup } from '../ui/setup';

const Center = ({ children }: { children: React.ReactNode }) => (
  <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 8, backgroundColor: useTheme().bg }}>{children}</View>
);
function Screens() {
  if (!useSetup().content) return <Setup />;
  return (
    <Stack>
      <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
      <Stack.Screen name="session/[id]" options={{ title: 'Session' }} />
      <Stack.Screen name="settings" options={{ title: 'Settings' }} />
    </Stack>
  );
}
export default function Layout() {
  const c = useTheme();
  return (
    <ThemeProvider value={{ ...DarkTheme, colors: { ...DarkTheme.colors, background: c.bg, card: c.surface, text: c.text, border: c.line, primary: c.accent } }}>
      <StatusBar style="light" />
      <CoachProvider
        loading={<Center><ActivityIndicator color={c.accent} accessibilityLabel="Loading" /></Center>}
        failed={(m) => <Center><T kind="heading">The app could not load your plan</T><T muted>{m}</T></Center>}>
        <Screens />
      </CoachProvider>
    </ThemeProvider>
  );
}

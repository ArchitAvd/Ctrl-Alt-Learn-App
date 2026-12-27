import Ionicons from '@expo/vector-icons/Ionicons';
import { router, Tabs } from 'expo-router';
import { Pressable } from 'react-native';
import { dueCards, redoQueue } from '../../feedback';
import { useCoach } from '../../state';
import { useTheme } from '../../ui';

export default function TabsLayout() {
  const c = useTheme();
  const { content, events, today } = useCoach();
  const due = dueCards(content.cards, events, today).length + redoQueue(events).filter((r) => r.due <= today).length;
  const tab = (name: string, title: string, icon: keyof typeof Ionicons.glyphMap, badge?: number) => (
    <Tabs.Screen name={name} options={{ title, tabBarBadge: badge || undefined, tabBarIcon: ({ focused, size }) => <Ionicons name={icon} color={focused ? c.accent : c.muted} size={size} /> }} />
  );
  return (
    <Tabs
      screenOptions={{
        tabBarActiveTintColor: c.accent,
        tabBarInactiveTintColor: c.muted,
        headerRight: () => (
          <Pressable accessibilityRole="button" accessibilityLabel="Settings" onPress={() => router.push('/settings')} style={{ padding: 12, marginRight: 4 }}>
            <Ionicons name="settings-outline" size={22} color={c.text} />
          </Pressable>
        ),
      }}>
      {tab('index', 'Today', 'today-outline')}
      {tab('week', 'Week', 'list-outline')}
      {tab('month', 'Month', 'calendar-outline')}
      {tab('review', 'Review', 'repeat-outline', due)}
      {tab('progress', 'Progress', 'stats-chart-outline')}
    </Tabs>
  );
}

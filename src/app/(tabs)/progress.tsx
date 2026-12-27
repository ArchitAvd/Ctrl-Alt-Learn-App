import { View } from 'react-native';
import { shortDate } from '../../dates';
import { hoursByWeek, streak, topicName, topicStats } from '../../feedback';
import { useCoach } from '../../state';
import { Panel, Row, Screen, Section, T, useTheme } from '../../ui';
import { ReviewCard } from '../../ui/coach';

export default function Progress() {
  const c = useTheme();
  const { content, events, planned, today, done } = useCoach();
  const weeks = hoursByWeek(events, today, 6);
  const target = content.plan.weeklyHours;
  const max = Math.max(target, ...weeks.map((w) => w.hours));
  const topics = topicStats(events);
  const reviews = content.reviews.filter((r) => r.date <= today).sort((a, b) => b.date.localeCompare(a.date));
  const solved = new Set([...done.values()].flatMap((s) => s.problems.filter((p) => p.result === 'solved').map((p) => p.url)).concat(events.flatMap((e) => (e.kind === 'redo' && e.result === 'solved' ? [e.url] : []))));
  const stat = (value: string | number, label: string) => <View key={label} style={{ flex: 1 }}><T kind="title">{value}</T><T kind="small" muted>{label}</T></View>;
  const H = 120;
  return (
    <Screen>
      <Panel><Row style={{ alignItems: 'flex-start' }}>{[stat(streak(planned, events, today), 'study days in a row'), stat(done.size, 'sessions done'), stat(solved.size, 'problems solved')]}</Row></Panel>

      <Section title="Hours per week">
        <Panel>
          <View style={{ height: H + 24, justifyContent: 'flex-end' }}>
            <View style={{ position: 'absolute', left: 0, right: 0, bottom: (target / max) * H, borderTopWidth: 1, borderColor: c.line }} />
            <Row style={{ alignItems: 'flex-end', gap: 8, borderBottomWidth: 1, borderColor: c.line }}>
              {weeks.map((w) => (
                <View key={w.start} accessible accessibilityLabel={`Week of ${shortDate(w.start)}: ${w.hours} hours`} style={{ flex: 1, alignItems: 'center' }}>
                  <T kind="small">{w.hours || ''}</T>
                  <View style={{ width: 24, height: (w.hours / max) * H, backgroundColor: c.bar, borderTopLeftRadius: 4, borderTopRightRadius: 4 }} />
                </View>
              ))}
            </Row>
          </View>
          <Row style={{ gap: 8 }}>{weeks.map((w) => <T key={w.start} kind="small" muted style={{ flex: 1, textAlign: 'center', fontSize: 12 }}>{shortDate(w.start)}</T>)}</Row>
          <T kind="small" muted>{`The line marks your ${target}-hour target. Weeks start on Monday.`}</T>
        </Panel>
      </Section>

      <Section title="Topics, weakest first">
        <Panel>
          {topics.length === 0 && <T>Topics appear here after your first session or quiz.</T>}
          {topics.map((t) => (
            <View key={t.topic} style={{ gap: 2 }}>
              <T bold>{topicName(content.plan, t.topic)}</T>
              <T kind="small" muted>{[t.confidence && `Confidence ${t.confidence} of 5`, t.quizTotal && `Quiz ${t.quizRight} of ${t.quizTotal} right`].filter(Boolean).join(' · ')}</T>
            </View>
          ))}
        </Panel>
      </Section>

      <Section title="Coach notes">{reviews.length ? reviews.map((r) => <ReviewCard key={r.id} review={r} />) : <Panel><T>Notes from your coach are kept here.</T></Panel>}</Section>
    </Screen>
  );
}

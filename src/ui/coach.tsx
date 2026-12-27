import { router } from 'expo-router';
import { Pressable, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { shortDate } from '../dates';
import { decisions, type Planned } from '../feedback';
import type { Review } from '../schema';
import { useCoach } from '../state';
import { Bullets, Button, Panel, Row, T, TrackLabel, useTheme } from '.';

export function SessionRow({ planned, note }: { planned: Planned; note?: string }) {
  const c = useTheme();
  const { done } = useCoach();
  const { session } = planned;
  const log = done.get(session.id);
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`${session.title}, ${log ? 'done' : `${session.minutes} minutes`}`} onPress={() => router.push(`/session/${session.id}`)}>
      <Panel>
        <Row>
          <View style={{ flex: 1, gap: 4 }}>
            <TrackLabel track={session.track} after={note ?? (log ? `${log.minutes} min logged` : `${session.minutes} min`)} />
            <T bold>{session.title}</T>
          </View>
          <Ionicons name={log ? 'checkmark-circle' : 'chevron-forward'} size={24} color={log ? c.good : c.muted} />
        </Row>
      </Panel>
    </Pressable>
  );
}

export function ReviewCard({ review }: { review: Review }) {
  const { content, events, log } = useCoach();
  const decided = decisions(events);
  const list = (title: string, items: string[]) => items.length > 0 && <View style={{ gap: 6 }}><T bold>{title}</T><Bullets items={items} /></View>;
  const title = (id: string) => content.days.flatMap((d) => d.sessions).find((s) => s.id === id)?.title ?? id;
  return (
    <Panel>
      <View style={{ gap: 2 }}>
        <T kind="small" muted>{shortDate(review.date)}</T>
        <T kind="heading">{review.title}</T>
      </View>
      <T>{review.summary}</T>
      {list('Going well', review.goingWell)}
      {list('Needs work', review.weak)}
      {list('What changed', review.changed)}
      {review.marks.map((m) => (
        <View key={m.sessionId} style={{ gap: 2 }}>
          <T bold>{`Your answer: ${m.score} out of 5`}</T>
          <T kind="small" muted>{title(m.sessionId)}</T>
          <T>{m.comment}</T>
        </View>
      ))}
      {review.proposals.map((p) => (
        <View key={p.id} style={{ gap: 8 }}>
          <T bold>{`Suggestion: ${p.title}`}</T>
          <T>{p.reason}</T>
          {decided.has(p.id) ? (
            <T kind="small" muted>{decided.get(p.id) ? 'Accepted. Your coach will apply it in the next update.' : 'Declined.'}</T>
          ) : (
            <Row>
              <Button title="Accept" onPress={() => log({ kind: 'decision', proposalId: p.id, accepted: true })} style={{ flex: 1 }} />
              <Button title="Decline" kind="plain" onPress={() => log({ kind: 'decision', proposalId: p.id, accepted: false })} style={{ flex: 1 }} />
            </Row>
          )}
        </View>
      ))}
    </Panel>
  );
}

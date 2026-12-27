import { useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { shortDate } from '../../dates';
import { cardStates, dueCards, redoQueue, topicName } from '../../feedback';
import type { Card } from '../../schema';
import { useCoach } from '../../state';
import { Button, OpenLink, Panel, Row, Screen, Section, T, useTheme } from '../../ui';

const shuffle = (n: number) => {
  const a = Array.from({ length: n }, (_, i) => i);
  for (let i = n - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};

function Quiz({ card, left, onNext }: { card: Card; left: number; onNext(): void }) {
  const c = useTheme();
  const { content, log } = useCoach();
  const order = useMemo(() => shuffle(card.choices.length), [card]);
  const [picked, setPicked] = useState<number>();
  const answered = picked !== undefined;
  const right = picked === card.answer;
  return (
    <Panel>
      <T kind="small" muted>{`${topicName(content.plan, card.topic)} · ${left} left`}</T>
      <T kind="heading">{card.question}</T>
      {order.map((i) => {
        const mark = answered && (i === card.answer ? 'right' : i === picked ? 'wrong' : undefined);
        const color = mark === 'right' ? c.good : mark === 'wrong' ? c.bad : c.line;
        return (
          <Pressable key={i} disabled={answered} accessibilityRole="button" accessibilityLabel={`${card.choices[i]}${mark === 'right' ? ', correct answer' : mark === 'wrong' ? ', your answer, not correct' : ''}`}
            onPress={() => { setPicked(i); log({ kind: 'quiz', cardId: card.id, topic: card.topic, correct: i === card.answer }); }}
            style={{ minHeight: 48, borderWidth: mark ? 2 : 1, borderColor: color, borderRadius: 10, padding: 12, flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <T style={{ flex: 1 }}>{card.choices[i]}</T>
            {mark && <Ionicons name={mark === 'right' ? 'checkmark-circle' : 'close-circle'} size={22} color={color} />}
          </Pressable>
        );
      })}
      {answered && (
        <View style={{ gap: 10 }}>
          <T bold color={right ? c.good : c.bad}>{right ? 'Correct' : 'Not quite. This one comes back tomorrow.'}</T>
          <T>{card.explanation}</T>
          <Button title={left > 1 ? 'Next' : 'Finish'} onPress={onNext} />
        </View>
      )}
    </Panel>
  );
}

export default function Review() {
  const { content, events, today, log } = useCoach();
  const due = dueCards(content.cards, events, today);
  // Keep the answered card on screen until "Next", although it is no longer due.
  const [current, setCurrent] = useState<Card>();
  const card = current ?? due[0];
  const left = due.length + (current && !due.some((d) => d.id === current.id) ? 1 : 0);
  if (!current && due[0]) setCurrent(due[0]);

  const redo = redoQueue(events);
  const next = [...cardStates(events).values()].map((s) => s.due).filter((d) => d > today).sort()[0];
  return (
    <Screen>
      <Section title="Quiz">
        {card ? <Quiz key={card.id} card={card} left={left} onNext={() => setCurrent(undefined)} /> : (
          <Panel><T>{`No cards due today.${next ? ` The next ones are due on ${shortDate(next)}.` : ' Cards appear as you reach each topic.'}`}</T></Panel>
        )}
      </Section>
      <Section title="Problems to redo">
        {redo.length === 0 && <Panel><T>Problems you mark as stuck come back here after three days.</T></Panel>}
        {redo.map((r) => (
          <Panel key={r.url}>
            <OpenLink link={r} />
            {r.due > today ? <T kind="small" muted>{`Ready on ${shortDate(r.due)}`}</T> : (
              <Row>
                <Button title="Solved" onPress={() => log({ kind: 'redo', title: r.title, url: r.url, result: 'solved' })} style={{ flex: 1 }} />
                <Button title="Still stuck" kind="plain" onPress={() => log({ kind: 'redo', title: r.title, url: r.url, result: 'stuck' })} style={{ flex: 1 }} />
              </Row>
            )}
          </Panel>
        ))}
      </Section>
    </Screen>
  );
}

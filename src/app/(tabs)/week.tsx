import { useState } from 'react';
import { View } from 'react-native';
import { addDays, DAY_SHORT, dayOfMonth, longDate, shortDate, weekDates, weekday, weekStart } from '../../dates';
import { phaseOn } from '../../feedback';
import { useCoach } from '../../state';
import { Button, Choices, Pager, Panel, Screen, T, useTheme } from '../../ui';
import { SessionRow } from '../../ui/coach';

export default function Week() {
  const c = useTheme();
  const { today, content, planned, done, log } = useCoach();
  const [anchor, setAnchor] = useState(() => (today < content.plan.start ? content.plan.start : today));
  const [moving, setMoving] = useState<string>();
  const dates = weekDates(anchor);
  const mine = planned.filter((p) => p.date >= dates[0] && p.date <= dates[6]);
  const minutes = mine.reduce((n, p) => n + (done.get(p.session.id)?.minutes ?? 0), 0);
  const finished = mine.filter((p) => done.has(p.session.id)).length;
  const share = Math.min(1, minutes / 60 / content.plan.weeklyHours);
  const inPlan = dates[6] >= content.plan.start && dates[0] <= content.plan.end;
  const moveTo = Array.from({ length: 8 }, (_, i) => addDays(today, i));

  return (
    <Screen>
      <Pager title={`${shortDate(dates[0])} – ${shortDate(dates[6])}`} onPrev={() => setAnchor(addDays(weekStart(anchor), -7))} onNext={() => setAnchor(addDays(weekStart(anchor), 7))} />
      <Panel>
        <T bold>{`${Math.round(minutes / 6) / 10} of ${content.plan.weeklyHours} hours · ${finished} of ${mine.length} sessions`}</T>
        <View accessibilityElementsHidden style={{ height: 8, borderRadius: 4, backgroundColor: c.line }}>
          <View style={{ height: 8, borderRadius: 4, width: `${share * 100}%`, backgroundColor: c.bar }} />
        </View>
        {inPlan && <T kind="small" muted>{phaseOn(content, dates[0] < content.plan.start ? content.plan.start : dates[0]).title}</T>}
      </Panel>
      {mine.length === 0 && (
        <Panel><T>{inPlan ? 'Your coach has not written this week day by day yet. The Month tab shows its topics.' : 'This week is outside your plan.'}</T></Panel>
      )}
      {dates.filter((d) => mine.some((p) => p.date === d)).map((date) => (
        <View key={date} style={{ gap: 8 }}>
          <T bold muted={date < today}>{date === today ? 'Today' : longDate(date)}</T>
          {mine.filter((p) => p.date === date).map((p) => (
            <View key={p.session.id} style={{ gap: 8 }}>
              <SessionRow planned={p} />
              {!done.has(p.session.id) && (moving === p.session.id ? (
                <Choices label="Move to" value={p.date} options={moveTo.map((d) => ({ value: d, label: `${DAY_SHORT[weekday(d)]} ${dayOfMonth(d)}` }))}
                  onChange={(to) => { setMoving(undefined); if (to !== p.date) log({ kind: 'move', sessionId: p.session.id, to }); }} />
              ) : <Button kind="plain" title="Move to another day" onPress={() => setMoving(p.session.id)} />)}
            </View>
          ))}
        </View>
      ))}
    </Screen>
  );
}

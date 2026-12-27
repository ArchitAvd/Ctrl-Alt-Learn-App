import example from '../../examples/plan.json';
import { parseContent, ProgressEvent, readPlanFile } from '.';

const text = (map: object) => JSON.stringify(map);

test('the example plan can be imported', () => {
  const { files, errors } = readPlanFile(text(example));
  expect(errors).toEqual([]);
  expect(parseContent(files).content!.plan.tracks.map((t) => t.name)).toEqual(['Technique', 'Songs']);
});
test('an export from the app can be imported', () =>
  expect(readPlanFile(text({ exportedAt: 'x', content: example, events: [] }))).toEqual(readPlanFile(text(example))));
test.each([['{', 'not valid JSON'], ['[]', 'does not contain'], ['null', 'does not contain'], ['{"a":1}', 'does not contain']])('%s is refused', (t, message) =>
  expect(readPlanFile(t).errors.join()).toContain(message));
test('a session must use a track from the plan', () => {
  const plan = example['content/plan.json'];
  const { errors } = readPlanFile(text({ ...example, 'content/plan.json': { ...plan, tracks: [plan.tracks[0]] } }));
  expect(errors).toContain('session 2030-01-12-songs: track songs is not in plan.json');
});
test('usual days saved by version 1.0 are still understood', () =>
  expect(ProgressEvent.parse({ id: 'a', at: '2030-01-07T10:00:00.000Z', kind: 'usual-days', oneTrack: [1], other: [] })).toMatchObject({ days: { 'one-track': [1], other: [] } }));

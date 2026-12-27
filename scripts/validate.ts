// Checks the content folder and the agent's rules. Bundled into the data repo as tools/validate.mjs.
//   node tools/validate.mjs [--today YYYY-MM-DD]
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { addDays, localDate, weekStart } from '../src/dates';
import { doneSessions } from '../src/feedback';
import { parseContent, ProgressFile, type ProgressEvent } from '../src/schema';

const root = process.cwd();
const flag = process.argv.indexOf('--today');
const today = flag > 0 ? process.argv[flag + 1] : localDate();
const HORIZON = 14;
const errors: string[] = [];

const read = (dir: string): Record<string, string> => {
  const full = path.join(root, dir);
  if (!fs.existsSync(full)) return {};
  return Object.fromEntries(
    (fs.readdirSync(full, { recursive: true }) as string[])
      .filter((f) => fs.statSync(path.join(full, f)).isFile())
      .map((f) => [`${dir}/${f.replace(/\\/g, '/')}`, fs.readFileSync(path.join(full, f), 'utf8')]),
  );
};
const git = (...args: string[]) => execFileSync('git', args, { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
const old = (file: string) => {
  try {
    return git('show', `HEAD:${file}`);
  } catch {
    return undefined;
  }
};

const files = read('content');
const parsed = parseContent(files);
errors.push(...parsed.errors);

const events: ProgressEvent[] = [];
for (const [file, text] of Object.entries(read('progress'))) {
  if (!file.endsWith('.json')) continue;
  try {
    events.push(...ProgressFile.parse(JSON.parse(text)).events);
  } catch {
    errors.push(`${file}: the app wrote something this validator cannot read; do not edit it, tell the user`);
  }
}

// What changed since the last commit.
let changed: string[] = [];
try {
  git('rev-parse', 'HEAD');
  changed = git('status', '--porcelain', '-z', '--untracked-files=all', '--no-renames').split('\0').filter(Boolean).map((l) => l.slice(3));
} catch {
  // No commits yet: there is nothing to compare with.
}
for (const f of changed) {
  if (!f.startsWith('content/')) errors.push(`${f}: only files in content/ may change`);
  const date = /^content\/days\/(\d{4}-\d{2}-\d{2})\.json$/.exec(f)?.[1];
  if (date && date < today) errors.push(`${f}: past days must not change`);
  if (date && date > addDays(today, HORIZON)) errors.push(`${f}: plan at most ${HORIZON} days ahead`);
  if (f.startsWith('content/reviews/') && old(f) !== undefined) errors.push(`${f}: an existing review must not change; add a new one`);
  if (f === 'content/plan.json' && old(f) !== undefined && !events.some((e) => e.kind === 'decision' && e.accepted))
    errors.push(`${f}: the plan may change only after an accepted proposal`);
}
if (changed.some((f) => f.startsWith('content/')) && !changed.some((f) => f.startsWith('content/reviews/'))) errors.push('content/reviews: every update needs a new review that explains it');

if (parsed.content) {
  const { plan, days, cards } = parsed.content;
  const sessions = new Map(days.flatMap((d) => d.sessions.map((s) => [s.id, s])));
  for (const id of doneSessions(events).keys()) if (!sessions.has(id)) errors.push(`session ${id} has been logged, so it must stay in content/days`);
  const cardIds = new Set(cards.map((c) => c.id));
  for (const e of events) if (e.kind === 'quiz' && !cardIds.has(e.cardId)) errors.push(`card ${e.cardId} has been answered, so it must stay in content/quizzes`);

  const limit = plan.weeklyHours * 60 * 1.1;
  const byWeek = new Map<string, number>();
  for (const d of days) byWeek.set(weekStart(d.date), (byWeek.get(weekStart(d.date)) ?? 0) + d.sessions.reduce((n, s) => n + s.minutes, 0));
  for (const [week, minutes] of byWeek) if (addDays(week, 6) >= today && minutes > limit) errors.push(`week of ${week}: ${minutes} minutes planned, the limit is ${Math.round(limit)}`);
}

if (errors.length) {
  console.error([...new Set(errors)].map((e) => `- ${e}`).join('\n'));
  console.error(`\n${new Set(errors).size} problem(s). Do not commit.`);
  process.exit(1);
}
console.log(`OK: ${parsed.content!.days.length} days, ${parsed.content!.cards.length} cards, ${parsed.content!.reviews.length} reviews, ${events.length} progress events.`);

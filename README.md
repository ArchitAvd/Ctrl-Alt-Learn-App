# Learning Coach

Android app that follows a learning plan for any subject. It works offline and ships without a plan: you add your own.

| Folder | What it holds |
|---|---|
| `src/app/` | Screens (Expo Router) |
| `src/schema/` | File formats shared by the app, the agent and the validator |
| `src/feedback/` | Review timing, redo queue, streak, statistics |
| `src/sync/` | GitHub client, sync, background refresh |
| `src/db/` | SQLite storage |
| `src/notifications/` | Reminders |
| `examples/plan.json` | A small example plan to copy from |
| `scripts/validate.ts` | The agent's validator |
| `scripts/build-apk.ps1` | Builds the signed APK |

## Adding a plan

The app asks for a plan when it first opens. There are two ways to give it one:

- **Private GitHub repository.** Enter `owner/name` and a fine-grained token with Contents set to read and write. The app reads `content/` and writes your progress to `progress/`. A person or an agent can update the plan there.
- **Plan file.** Choose one JSON file on the phone, in the form of [examples/plan.json](examples/plan.json). Each key is a path in `content/`, and each value is that file. A file exported from Settings can be imported too.

| File | What it holds |
|---|---|
| `content/plan.json` | Goal, dates, weekly hours, study areas (`tracks`), phases, check-ins |
| `content/days/YYYY-MM-DD.json` | The sessions of one day |
| `content/quizzes/<id>.json` | Quiz cards |
| `content/reviews/<id>.json` | Notes from the coach |

`tracks` are your own study areas, up to six. Sessions and phases refer to them by `id`. The exact format is in `src/schema/index.ts`.

## Commands

- `npm test` and `npm run typecheck`
- `npm run build:apk`: writes `android/app/build/outputs/apk/release/app-release.apk`
- `npm run build:validator -- --outfile=<your data repository>/tools/validate.mjs`: run after changing `src/schema` or `scripts/validate.ts`, then commit the result there

Raise `versionCode` in `app.json` before building an update. Run `npx expo prebuild --platform android --clean` after changing `app.json` or native packages.

The APK script expects a JDK 17 in a folder inside `../tools/jdk17`.

## Privacy

Plans, progress, notes and answers never belong in this repository. They stay on the phone and in the private data repository. The GitHub token is typed into the app and kept in Android's secure storage.

## Signing key

Release builds use `%USERPROFILE%\.learning-coach\`. Back up that folder somewhere private: without it, an update cannot be installed over the current app. It is never part of this repository.

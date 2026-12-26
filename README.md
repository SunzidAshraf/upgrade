# UpGrade

**One quiet place for a student's day: classes, research, exams, marks and tuition. It works offline, needs no account, and keeps your data on your device.**

[Open the web app](https://sunzidashraf.github.io/upgrade/) · [Download for Android](https://github.com/SunzidAshraf/upgrade/releases/latest)

Choose **Try it with made-up data** to look around. Everyone and everything in the pictures is made up.

<img src="docs/laptop.png" width="760" alt="Today on a laptop: the next meeting, the day's schedule, tasks and what is coming up">

<img src="docs/phone-today.png" width="230" alt="Today on a phone"> <img src="docs/phone-paper.png" width="230" alt="A paper with its stage, code and writing progress"> <img src="docs/phone-marks.png" width="230" alt="Marks and what is needed for an A, in dark mode">

<img src="docs/tablet.png" width="480" alt="A research group on an iPad, with tasks carried over from the last meeting">

## Why it exists

A master's student who also does research and helps run thesis groups keeps their day in many places: a routine PDF, chat groups, a notes app, a fee slip. UpGrade opens on one screen that answers "what is next today?" and keeps the rest one tap away. Any section you don't need can be hidden.

## What it does

- **Today:** classes, consultation hours, meetings, exams, deadlines and personal tasks in time order, with a line showing the time now.
- **Research:** papers with a stage and separate code and writing progress. Thesis groups with a meeting log, where unfinished tasks carry over to the next meeting. Your own thesis, with steps, chapters and an experiment log.
- **Studies:** weekly routine, assignments, exams and exam duties. Marks show what you still need for an A. The CGPA calculator lets you try different grades.
- **More:** tuition and payments, academic calendar, five colours, light and dark themes.

Grades follow BRAC University's scale, where 90 or more is an A. UpGrade is a personal project and is not affiliated with the university.

## Your data

There is no server, account or tracking. Everything is stored on your device. **More > Backup and restore** saves one file that you keep, and that also moves your data to a new device. A backup is checked completely before it replaces anything, and one copy of the old data is kept.

## Devices

| Device | How to install | Reminders |
| --- | --- | --- |
| Android | Download the APK from Releases | Yes, also when the app is closed |
| iPhone, iPad | Safari > Share > Add to Home Screen | No |
| Windows, Mac, Linux | Install button in Chrome or Edge, or use it in the browser | No |

The layout changes with the screen: a bottom bar on phones, a slim side bar on tablets and sideways phones, and a full side bar on laptops.

## How it is built

React and TypeScript, with Vite. Data is kept in IndexedDB through Dexie, and Zod checks every write and every backup. The Android app wraps the same code with Capacitor and sets exact alarms for reminders.

- `src/model.ts`: what is stored, and the checks it must pass
- `src/logic.ts`: marks, CGPA, tuition and reminder times
- `src/store.ts`: storage, undo, backup and restore
- `src/Today.tsx`, `Research.tsx`, `Studies.tsx`, `More.tsx`: the screens

## Tests

Unit tests cover dates, grades, fees, reminder times and damaged backups. Browser tests run in Chrome and in Safari's engine. They open every screen at nine sizes, in light and dark, and check that nothing is cut off or too small to tap. They also run the main tasks from start to finish, including offline use and moving a backup to another browser.

```
npm install
npm run dev
npm test
npm run build && npm run e2e
```

For Android, run `npm run build:android`, then `gradlew assembleRelease` in `android/`. The signing key is kept outside this folder. Without it the build is unsigned.

## Known limits

- Devices do not sync. A backup file moves the data.
- iPhone and iPad layouts are tested with Safari's engine, not yet on real devices.
- Course planner, degree plan, offered courses and PDF import are not built yet.

Designed by [Sunzid Ashraf Mahi](https://sunzidashraf.vercel.app).

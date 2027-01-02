<img src="public/icon-192.png" width="96" alt="The UpGrade logo: a graduation cap over an open book, with an orange arrow climbing past it">

# UpGrade

**One quiet place for a student's day: classes, research, exams, marks and tuition. It works offline, needs no account, and keeps your data on your device.**

[Open the web app](https://sunzidashraf.github.io/upgrade/) · [Download for Android](https://github.com/SunzidAshraf/upgrade/releases/latest)

Choose **Try it with made-up data** to look around. Everyone and everything in the pictures is made up.

<img src="docs/laptop.png" width="760" alt="Today on a laptop: the next meeting, the day's schedule, tasks and what is coming up">

<img src="docs/phone-today.png" width="230" alt="Today on a phone"> <img src="docs/phone-paper.png" width="230" alt="A paper with its stage, code and writing progress"> <img src="docs/phone-marks.png" width="230" alt="Marks and what is needed for an A, in dark mode">

<img src="docs/phone-routine.png" width="230" alt="Picking classes found in a routine PDF, with a warning about two at the same time"> <img src="docs/phone-scores.png" width="230" alt="Experiment scores as a chart above the list of runs"> <img src="docs/phone-planner.png" width="230" alt="Semester planner: courses that fit together, with cost and CGPA">

<img src="docs/phone-degree.png" width="230" alt="Degree plan: credits finished, planned and left, and the grades a CGPA goal needs"> <img src="docs/phone-search.png" width="230" alt="Search results from the reading list, a research group and meeting notes"> <img src="docs/phone-reading.png" width="230" alt="Papers to read and papers already read, each with a note on what it found, in dark mode">

<img src="docs/tablet.png" width="480" alt="A research group on an iPad, with tasks carried over from the last meeting">

## Why it exists

A master's student who also does research and helps run thesis groups keeps their day in many places: a routine PDF, chat groups, a notes app, a fee slip. UpGrade opens on one screen that answers "what is next today?" and keeps the rest one tap away. Any section you don't need can be hidden.

## What it does

- **Today:** classes, consultation hours, meetings, exams, deadlines and personal tasks in time order, with a line showing the time now.
- **Research:** papers with a stage and separate code and writing progress. Thesis groups with a meeting log, where unfinished tasks carry over to the next meeting. Your own thesis, with steps, chapters and an experiment log that charts your scores from run to run. Compare two runs to see which settings changed, or copy the log as a LaTeX or Word table with the best run in bold.
- **Reading list:** papers to read, each with a note on what it found and the project it is for. Paste BibTeX from Google Scholar or Zotero to add many at once. What you have read becomes a LaTeX or Word table for the related work chapter.
- **Group reports:** who finished which task and when, on one page for the supervisor. Emails are left out.
- **Studies:** weekly routine, assignments, exams and exam duties. Choose the university's routine PDF, tick your classes, and they are in your week, with a warning when two are at the same time. Marks show what you still need for an A. The CGPA calculator lets you try different grades. After three marks, a forecast shows the range your final mark will likely fall in.
- **Semester planner:** add the courses you might take, by hand or from the routine PDF. It lists every set that fits together, fewest days on campus first, with the cost after your waiver and the CGPA it could lead to. One tap sets up the semester.
- **Degree plan:** credits finished, planned and left, semester by semester, and the grades you need for the CGPA you want. The rules of BRACU's M.Sc. and M.Engg. in CSE are built in, such as CSE791 before the thesis and at most two electives from outside your specialization. For any other degree, enter the credits yourself.
- **Ahead:** a view of the next six weeks shows which one is busiest. When you set a meeting, it finds hours you are free. Before an exam or deadline, it can spread the work over your quietest days. One calendar file puts classes, meetings, exams and deadlines in Apple, Google, Samsung or Outlook calendar.
- **Search:** one box for tasks, notes, students, papers, courses, exams and the rest.
- **More:** tuition and payments, academic calendar, a one-page semester review, twelve colours that also change the logo, light and dark themes.

Grades follow BRAC University's scale, where 90 or more is an A. UpGrade is a personal project and is not affiliated with the university.

## Your data

There is no server, account or tracking. The Android app asks GitHub up to twice a day whether there is a newer version, and sends nothing about you or your data. PDFs are read on the device too. Everything is stored on your device. **More > Backup and restore** saves one file that you keep, and that also moves your data to a new device. A backup is checked completely before it replaces anything, and one copy of the old data is kept.

The Android app also keeps a second copy in its own private folder. If the phone loses power during a save, Android can drop later entries or the whole database, so UpGrade checks this at every start and brings the data back.

## Devices

| Device | How to install | Reminders |
| --- | --- | --- |
| Android | Download the APK from Releases once. Use More → App updates to check for a release or enable automatic downloads. Tap Install when ready and confirm any Android prompts. Web users can check for updates from the same screen | Yes, also when the app is closed |
| iPhone, iPad | Safari > Share > Add to Home Screen | Through your calendar |
| Windows, Mac, Linux | Install button in Chrome or Edge, or use it in the browser | Through your calendar |

The layout changes with the screen: a bottom bar on phones, a slim side bar on tablets and sideways phones, and a full side bar on laptops.

## How it is built

React and TypeScript, with Vite. Data is kept in IndexedDB through Dexie, and Zod checks every write and every backup. The Android app wraps the same code with Capacitor and sets exact alarms for reminders.

- `src/model.ts`: what is stored, and the checks it must pass
- `src/logic.ts`: marks, CGPA, tuition and reminder times
- `src/plan.ts`: course combinations, free hours, study days and the marks forecast
- `src/credits.ts`: the degree plan, with BRACU's courses and rules
- `src/cite.ts`: reads BibTeX and makes the related work table
- `src/find.ts`: the search
- `src/tables.ts`: reports, the semester review and thesis tables
- `src/routine.ts`: finds classes in a routine PDF by where the text sits on the page (PDF.js reads the file)
- `src/calendar.ts`: the calendar file
- `src/theme.ts`: the colours and the logo, also used to draw every app icon
- `src/update.ts` and `UpdaterPlugin.java`: finds a newer Android version and installs it over the old one. Android refuses a file that is damaged or not signed with the same key
- `src/store.ts`: storage, undo, backup and restore
- `src/Today.tsx`, `Research.tsx`, `Studies.tsx`, `Planner.tsx`, `Degree.tsx`, `Reading.tsx`, `Search.tsx`, `Reports.tsx`, `More.tsx`: the screens

## Tests

Unit tests cover dates, grades, fees, reminder times, calendar files, routine reading, course combinations, degree rules, BibTeX, search, the forecast, thesis tables, damaged backups and a lost database. Browser tests run in Chrome and in Safari's engine. They open every screen at nine sizes, in light and dark, and check that nothing is cut off or too small to tap. They also run the main tasks from start to finish, including offline use and moving a backup to another browser.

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
- The routine reader is made for BRACU's postgraduate routine of Fall 2026, where each row has a course code, a day and a time. That PDF has no end times, so you choose the class length. A scanned PDF can't be read.
- The second copy is only in the Android app. In a browser, the backup file is the only other copy.
- The calendar file is a copy. Later changes in UpGrade do not reach the calendar.
- The semester planner does not know prerequisites or seat limits. The degree rules come from BRACU's programme page as read in December 2026. Check both with the university.
- The forecast assumes the rest of the course goes like the marks so far. In made-up semesters it is right about 8 times out of 10.
- Group reports count tasks finished in version 1.3 or later.

## Licence

[MIT](LICENSE)

Designed by [Sunzid Ashraf Mahi](https://sunzidashraf.vercel.app).

## MSc workspace in 1.7.0

Open **Today → My day at a glance** for classes, the next room, assignments, a study suggestion, attendance, grade targets, thesis actions, fees and degree progress. Suggestions use the earliest deadline. The planned finish assumes you pass the scheduled credits. Confirm exceptions and clearance with your department.

1. In **More → Academic records**, add the semester dates and holidays. Choose this semester when editing each existing weekly time. Unlinked times repeat indefinitely. Archive the semester to pause its linked schedule.
2. In **Studies → Grades**, open a course. Set the attendance policy in Course details, then record each session. Enter attendance marks separately once confirmed. When adding a mark, select raw scores for equally weighted quizzes with the same maximum. Bonus and moderation apply to Grade scenarios only.
3. Under **Academic records**, add supervisor actions, thesis details and standing decisions. Review entries link to existing readings and metrics link to existing experiments. PDF attachments are limited to 6 MB each and 18 MB in total.
4. For offline transfers, open **More → Backup and restore → Encrypted copies**. Export on one device, then preview the file with the same passphrase on the other. Open **Recover individual records**, compare differences and copy selected records. Repeat in reverse for changes on the second device. Choosing Restore replaces the whole database. Deletions do not propagate. Keep an external backup before merging.
5. Automatic encrypted copies retain five versions locally while enabled in the current session. Re-enable after reopening. Only encrypted exports and these versions are encrypted. Ordinary backups and the underlying database remain readable. The optional privacy screen hides the interface and has no in-app passphrase reset.

Version 2 backups require this updated app. It still reads version 1 backups. Keep the older installation and a separate original backup until you have checked the transfer.

## Study tools and performance

* More → Study tools has a focus timer, planned and completed minutes, weekly goals, revision, flashcards, GPA trends and expenses. Keeping the timer open is optional. Return to log completed minutes. The timer has no background alarm.
* More → Academic calendar shows a month, a week and the selected day. Move an individual event by dragging it onto a day or edit its date. Import single all-day .ics entries only. Their start dates appear in the calendar. They do not cancel classes automatically.
* Weekly times can have skip dates or a single makeup date. Weekly repetitions of assignments and exams create independent events.
* Enter any confirmed prerequisites in the semester planner. Checks use completed courses and the CSE791 thesis rule. Confirm exceptional cases with advising.
* More → Academic records contains publication and dataset records. Grades → course → Course library stores resource URLs and plain text. It does not render mathematical notation or Markdown.
* Backup and restore keeps the latest 20 deletion batches in local storage outside exported backups. A recovered batch cannot overwrite an existing record. Export encrypted copies separately.

Run node scripts/stress.mjs after the production build. It uses a temporary Chrome profile with synthetic demo data and the service worker disabled. It measures reload until the Today summary appears and navigation until the More heading appears, three times. The benchmark adds 40,100 rows across eight tables. It does not measure cold installation, Android battery use, or frame rate.

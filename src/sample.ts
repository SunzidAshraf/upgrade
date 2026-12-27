import { addDays, parse } from "./dates";
import { semestersFrom } from "./credits";
import { emptyData, newSettings, type Data } from "./model";

/** Made-up data for the demo, placed around today so every screen has something to show. */
export function sample(today: string): Data {
  const d = emptyData(), on = (n: number) => addDays(today, n), wd = parse(today).getDay();
  let n = 0;
  const id = () => `demo-${++n}`;
  d.settings = [newSettings(on(-9))];
  d.papers = [
    { id: "p1", title: "Low-light object detection", stage: 3, code: 80, writing: 35, due: on(21), touched: on(-1) },
    { id: "p2", title: "Trust in AI answers survey", stage: 1, code: 0, writing: 10, due: "", touched: on(-4) },
    { id: "p3", title: "Crop image dataset", stage: 6, code: 100, writing: 100, due: "", touched: on(-34) },
  ];
  const m = (name: string) => ({ name, email: `${name.slice(-1).toLowerCase()}@example.com` });
  d.groups = [
    { id: "g1", name: "Group 1", topic: "Handwriting recognition", defense: on(101), plan: "Check dataset quality. Agree on the first model.", touched: on(-8), members: [m("Student A"), m("Student B"), m("Student C")] },
    { id: "g2", name: "Group 2", topic: "Traffic sign detection", defense: on(63), plan: "Review baseline results. Decide what goes in the pre-defense slides.", touched: on(-7), members: [m("Student D"), m("Student E")] },
  ];
  d.groupTasks = [
    { id: id(), groupId: "g1", title: "Clean the dataset", who: "Whole group", done: false, carried: false },
    { id: id(), groupId: "g2", title: "Train the baseline model", who: "Student D", done: false, carried: true },
    { id: id(), groupId: "g2", title: "Make the results table", who: "Student E", done: false, carried: false },
    { id: id(), groupId: "g2", title: "Fix the image labels", who: "Whole group", done: true, carried: false },
  ];
  d.tasks = [
    { id: id(), title: "Write a summary for CSE791", date: today, done: false, paperId: "" },
    { id: id(), title: "Rerun experiment 3", date: today, done: false, paperId: "p1" },
    { id: id(), title: "Gym", date: today, done: true, paperId: "" },
    { id: id(), title: "Pay electricity bill", date: on(-1), done: false, paperId: "" },
    { id: id(), title: "Email the venue about the page limit", date: on(3), done: false, paperId: "p1" },
  ];
  const ev = (kind: "meeting" | "exam" | "duty" | "assignment", title: string, days: number, time: string, place: string, owner = "") =>
    ({ id: id(), kind, title, date: on(days), time, place, owner, done: false });
  d.events = [
    ev("meeting", "", 0, "15:00", "Online", "g2"), ev("meeting", "", 2, "11:00", "Library, level 5", "g1"),
    ev("assignment", "CSE754 Assignment 1", 1, "23:59", "Image classifier report"), ev("assignment", "CSE791 Proposal draft", 6, "18:00", "Two pages"),
    ev("exam", "CSE711 Quiz 2", 7, "18:30", "Room 09B-12. Chapters 3 and 4"), ev("exam", "CSE754 Midterm", 30, "18:30", "Room 10A-04. Weeks 1 to 6"),
    ev("duty", "Statistics midterm", 3, "09:00", "Room 302. Arrive 20 minutes early"),
  ];
  const log = (owner: string, days: number, text: string) => ({ id: id(), owner, date: on(days), text, at: ++n });
  d.logs = [
    log("p1", -5, "Agreed to add one more baseline and shorten the introduction."), log("g1", -8, "Chose the dataset and split the reading list."),
    log("g2", -7, "Reviewed the labels. Baseline training was not finished."), log("thesis", -1, "Tuned the learning rate. Next, try a larger batch."),
  ];
  d.steps = thesisSteps().map((s, i) => ({ ...s, done: i < 2 }));
  d.chapters = thesisChapters().map((c, i) => ({ ...c, progress: [60, 40, 10, 0, 0][i] }));
  d.experiments = [
    { id: id(), title: "Baseline", settings: "10 epochs, batch 32", result: "Accuracy 71.2%", date: on(-24), score: 71.2 },
    { id: id(), title: "More training images", settings: "10 epochs, flipped and cropped copies", result: "Accuracy 72.9%", date: on(-17), score: 72.9 },
    { id: id(), title: "Larger model", settings: "10 epochs, batch 16", result: "Accuracy 72.1%. It learns the training images by heart", date: on(-9), score: 72.1 },
    { id: id(), title: "Smaller learning rate", settings: "10 epochs, learning rate 0.0003", result: "Accuracy 73.8%, best so far", date: on(-1), score: 73.8 },
  ];
  const slot = (day: number, start: string, end: string, title: string, place: string, kind: "class" | "consultation") => ({ id: id(), day: (day + 7) % 7, start, end, title, place, kind });
  d.slots = [
    slot(wd, "11:00", "12:30", "Consultation hours", "TA room", "consultation"), slot(wd, "18:30", "21:30", "CSE711 Advanced Machine Learning", "Room 09B-12", "class"),
    slot(wd + 2, "18:30", "21:30", "CSE754 Deep Learning for Computer Vision", "Room 10A-04", "class"), slot(wd + 6, "18:30", "21:30", "CSE791 Research Methodology", "Room 08C-06", "class"),
  ];
  const c = (code: string, name: string, items: [string, number, number | null][]) =>
    ({ id: id(), code, name, credits: 3, grade: "A", finished: false, semester: "This semester", items: items.map(([x, outOf, got]) => ({ name: x, outOf, got })) });
  d.courses = [
    c("CSE711", "Advanced Machine Learning", [["Quiz 1", 5, 4.5], ["Assignment 1", 10, 9.5], ["Presentation", 10, 8.5], ["Midterm", 30, null], ["Final", 45, null]]),
    c("CSE754", "Deep Learning for Computer Vision", [["Quiz 1", 10, 8], ["Project", 30, null], ["Midterm", 25, null], ["Final", 35, null]]),
    c("CSE791", "Research Methodology and Seminar", [["Presentation", 20, null], ["Proposal", 30, null], ["Final", 50, null]]),
  ];
  d.bills = [{ id: "b1", name: "This semester", credits: 9, perCredit: 6600, waiver: 0, semesterFee: 4500, other: 0, order: 1 }];
  d.payments = [{ id: id(), billId: "b1", amount: 30000, date: on(-15), note: "First payment" }];
  d.dates = [{ id: id(), title: "Classes begin", date: on(-13) }, { id: id(), title: "Midterm week", date: on(27) }, { id: id(), title: "Final exams", date: on(90) }];
  const option = (code: string, name: string, teacher: string, day: number, start = "18:30", end = "21:30", must = false) => ({ id: id(), code, name, teacher, credits: 3, must, meets: [{ day, start, end, room: "" }] });
  d.options = [
    option("CSE752", "Deep Neural Networks", "Teacher A", 6, undefined, undefined, true), option("CSE758", "Data Mining", "Teacher B", 6), option("CSE761", "Big Data Analytics", "Teacher C", 4),
    option("CSE755", "Generative Machine Learning", "Teacher D", 2), option("CSE755", "Generative Machine Learning", "Teacher E", 3), option("CSE799B", "Network Science", "Teacher F", 6, "14:00", "17:00"),
  ];
  const [, next, after, last3] = semestersFrom(today), plan = (code: string, name: string, semester: string, credits = 3) => ({ id: id(), code, name, credits, semester });
  d.degree = [{ id: "main", program: "ds", name: "", total: 36, goal: 4 }];
  d.plans = [plan("CSE752", "Deep Neural Networks", next), plan("CSE761", "Big Data Analytics", next), plan("CSE731", "HCI and Design", next), plan("CSE700", "Thesis", after, 6), plan("CSE700", "Thesis", last3, 6)];
  const read = (title: string, authors: string, year: string, paperId: string, days: number, note = "") => ({ id: id(), title, authors, year, url: "", paperId, read: days < 0, readOn: days < 0 ? on(days) : "", note, added: on(-20) });
  d.readings = [
    read("Seeing in very dark scenes", "Ada Example, Ben Sample", "2024", "p1", 0), read("A small dataset of night streets", "Cem Example, Dia Sample, Eli Test", "2025", "p1", 0), read("Why people trust fluent answers", "Fay Example", "2023", "p2", 0),
    read("Training detectors with few labels", "Gia Test, Hal Sample, Ivo Example", "2022", "thesis", -3, "Copying labels between similar images helps most when fewer than 500 are labelled."), read("Brightening images before detection", "Jo Sample, Kim Test", "2023", "p1", -11, "Brightening first adds noise. Training on dark images works better."),
  ];
  const did = (owner: string, days: number, who: string, title: string) => ({ id: id(), date: on(days), kind: "task" as const, owner, who, title });
  const last = d.groupTasks.find((t) => t.done)!;
  d.history = [
    { ...did("g2", 0, last.who, last.title), id: `t-${last.id}` }, did("g2", -7, "Student D", "Collect the sign images"), did("g2", -7, "Student E", "Read three papers on detection"), did("g1", -8, "Student A", "Compare two datasets"),
    { id: id(), date: on(-12), kind: "stage", owner: "p1", who: "", title: "Low-light object detection", from: 1, to: 2 }, { id: id(), date: on(-6), kind: "stage", owner: "p1", who: "", title: "Low-light object detection", from: 2, to: 3 },
  ];
  return d;
}
export const thesisSteps = () =>
  ["Topic and supervisor", "Literature review", "Proposal", "Method and code", "Experiments", "Writing", "Pre-defense", "Defense", "Final submission"]
    .map((title, order) => ({ id: `step-${order}`, title, done: false, order }));
export const thesisChapters = () =>
  ["Introduction", "Related work", "Method", "Results", "Conclusion"].map((title, order) => ({ id: `chapter-${order}`, title, progress: 0, order }));

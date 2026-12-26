import { DAYS } from "./dates";

export type Piece = { text: string; x: number; y: number; page: number };
export type Meet = { day: number; start: string; end: string; room: string };
/** One section of a course, with every day it meets. */
export type FoundClass = { code: string; name: string; teacher: string; meets: Meet[] };

const DAY = "(?:sun|mon|tues?|wed(?:nes)?|thu(?:rs)?|fri|sat(?:ur)?)(?:day)?";
const TIME = "\\d{1,2}[:.]\\d{2}\\s*(?:[ap]\\.?m\\.?)?";
const WHEN = new RegExp(`\\b(${DAY}(?:\\s*(?:,|&|/|\\+|and)\\s*${DAY})*)\\b[^a-z0-9]{0,6}(${TIME})(?:\\s*(?:-|–|—|to)\\s*(${TIME}))?`, "gi");
const CODE = /\b([A-Z]{2,4})[ -]?(\d{3}[A-Z]?)\b/;
const ROOM = /\b\d{2}[A-Z]-\d{2}[A-Z]?\b|\bUB\d{4,5}\b/;

/** Some PDFs from Word store the joined letters “ti” as another character: “GeneraYve”, “Rou6ne”. */
export const repair = (s: string) => s.replace(/([a-z])[Y6](?=[a-z])/g, "$1ti").replace(/\s+/g, " ").trim();
/** “6:30pm” becomes “18:30”. A time that could be morning or evening is not guessed. */
export const readTime = (s: string) => {
  const m = s.match(/^(\d{1,2})[:.](\d{2})\s*([ap])?/i);
  if (!m || +m[2] > 59) return "";
  let h = +m[1];
  if (m[3]) { if (h < 1 || h > 12) return ""; h = (h % 12) + (m[3].toLowerCase() === "p" ? 12 : 0); } else if (m[1].length < 2 || h > 23) return "";
  return `${String(h).padStart(2, "0")}:${m[2]}`;
};
const dayOf = (s: string) => DAYS.findIndex((d) => d.slice(0, 3).toLowerCase() === s.slice(0, 3).toLowerCase());

/** Finds the rows that have a course code, a day and a time, and looks up course names listed elsewhere. */
export function findClasses(pieces: Piece[]): FoundClass[] {
  const words = pieces.map((p) => ({ ...p, text: repair(p.text) })).filter((p) => p.text);
  const lines: Piece[][] = [];
  for (const p of words.slice().sort((a, b) => a.page - b.page || b.y - a.y || a.x - b.x)) {
    const last = lines[lines.length - 1];
    if (last && last[0].page === p.page && Math.abs(last[0].y - p.y) < 4) last.push(p); else lines.push([p]);
  }
  const names = new Map<string, string>(), found = new Map<string, FoundClass>();
  for (const line of lines) {
    line.sort((a, b) => a.x - b.x);
    const text = line.map((p) => p.text).join(" "), code = text.match(CODE);
    if (!code) continue;
    const key = code[1] + code[2], times = [...text.matchAll(WHEN)];
    if (!times.length) {
      // The name is in the column right after the code, and may be written over two lines.
      const at = line.find((p) => p.text.replace(/[ -]/g, "").startsWith(key));
      if (!at || names.has(key)) continue;
      const inside = at.text.replace(CODE, "").replace(/^[\s:.-]+/, "");
      const near = words.filter((p) => p.page === at.page && Math.abs(p.y - at.y) < 8 && p.x > at.x + 5).sort((a, b) => a.x - b.x);
      const name = inside || near.filter((p) => p.x - near[0].x < 5).sort((a, b) => b.y - a.y).map((p) => p.text).join(" ");
      if (name && !/^(prof|dr|mr|mrs|ms)\b/i.test(name)) names.set(key, name.slice(0, 120));
      continue;
    }
    const teacher = text.slice(code.index! + code[0].length, times[0].index).replace(/^[^A-Za-z0-9]+|[^A-Za-z0-9.)]+$/g, "").slice(0, 60);
    const meets: Meet[] = [];
    times.forEach((m, i) => {
      const start = readTime(m[2]), end = m[3] ? readTime(m[3]) : "", rest = text.slice(m.index + m[0].length, times[i + 1]?.index);
      if (!start) return;
      for (const d of m[1].match(new RegExp(DAY, "gi"))!) {
        const x = { day: dayOf(d), start, end: end > start ? end : "", room: rest.match(ROOM)?.[0] ?? "" };
        if (!meets.some((y) => y.day === x.day && y.start === x.start)) meets.push(x);
      }
    });
    if (meets.length) found.set([key, teacher, ...meets.map((x) => x.day + x.start)].join("|"), { code: key, name: "", teacher, meets });
  }
  return [...found.values()].map((c) => ({ ...c, name: names.get(c.code) ?? "" })).sort((a, b) => a.code.localeCompare(b.code) || a.meets[0].day - b.meets[0].day || a.meets[0].start.localeCompare(b.meets[0].start));
}

/** Reads the PDF on the device. Nothing is sent anywhere. */
export async function readRoutine(file: File) {
  if (file.size > 1.5e7) throw new Error("That PDF is too large. Choose the course routine on its own.");
  const [pdf, { default: PdfWorker }] = await Promise.all([import("pdfjs-dist/legacy/build/pdf.min.mjs"), import("pdfjs-dist/legacy/build/pdf.worker.min.mjs?worker")]);
  const worker = new PdfWorker(), pieces: Piece[] = [];
  pdf.GlobalWorkerOptions.workerPort = worker;
  try {
    const doc = await pdf.getDocument({ data: new Uint8Array(await file.arrayBuffer()), verbosity: 0 }).promise;
    for (let n = 1; n <= Math.min(doc.numPages, 60); n++) {
      const reader = (await doc.getPage(n)).streamTextContent().getReader();
      for (let r = await reader.read(); !r.done; r = await reader.read())
        for (const i of r.value.items) if ("str" in i && i.str.trim()) pieces.push({ text: i.str, x: i.transform[4], y: i.transform[5], page: n });
    }
  } catch (e) {
    console.warn(e);
    throw new Error("That file could not be read. Choose the routine as a PDF without a password.");
  } finally { worker.terminate(); }
  const list = findClasses(pieces);
  if (!list.length) throw new Error(pieces.length ? "No class times were found in that PDF. You can add them by hand." : "That PDF is a picture, so its text can’t be read. You can add classes by hand.");
  return list;
}

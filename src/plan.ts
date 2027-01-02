import { inSession } from "./academic";
import { addDays, daysBetween, minutes, parse } from "./dates";
import { marks } from "./logic";
import { GRADES, type Data, type Row } from "./model";

type Option = Row<"options">;
type Span = { day: number; start: string; end: string };
export const overlaps = (a: Span, b: Span) => a.day === b.day && a.start < b.end && b.start < a.end;
export const clashes = (a: { meets: Span[] }, b: { meets: Span[] }) => a.meets.some((x) => b.meets.some((y) => overlaps(x, y)));
export const hm = (m: number) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;

export type Combo = { picks: Option[]; days: number[]; credits: number };
/** Every way to take `count` different courses without two at the same time. Fewest days on campus first. */
export function combos(all: Option[], count: number): Combo[] {
  // Storage returns courses in no useful order, so sort them to always show plans the same way.
  const options = all.slice().sort((a, b) => a.code.localeCompare(b.code) || a.meets[0].day - b.meets[0].day || a.meets[0].start.localeCompare(b.meets[0].start));
  const codes = [...new Set(options.map((o) => o.code))], must = new Set(options.filter((o) => o.must).map((o) => o.code)), out: Combo[] = [];
  const next = (i: number, picks: Option[]) => {
    if (out.length >= 3000) return;
    if (picks.length === count) {
      if ([...must].every((c) => picks.some((p) => p.code === c)))
        out.push({ picks, days: [...new Set(picks.flatMap((p) => p.meets.map((m) => m.day)))].sort(), credits: picks.reduce((a, p) => a + p.credits, 0) });
      return;
    }
    if (codes.length - i < count - picks.length) return;
    // A “must take” section is the only section of that course worth trying.
    for (const o of options.filter((x) => x.code === codes[i] && (!must.has(codes[i]) || x.must))) if (!picks.some((p) => clashes(p, o))) next(i + 1, [...picks, o]);
    if (!must.has(codes[i])) next(i + 1, picks);
  };
  if (count > 0) next(0, []);
  return out.sort((a, b) => a.days.length - b.days.length || a.picks.map((p) => p.code).join().localeCompare(b.picks.map((p) => p.code).join()));
}

/** Up to six free hours in the days after `from`, one before and one after 1 PM each day. Fridays are left out. */
export function freeTimes(d: Data, from: string, skip = "", length = 60) {
  const out: { date: string; time: string }[] = [];
  for (let i = 0; i < 10 && out.length < 6; i++) {
    const date = addDays(from, i), day = parse(date).getDay();
    if (day === 5) continue;
    const busy = [
      ...d.slots.filter((s) => s.day === day && inSession(d,s,date)).map((s) => [minutes(s.start), minutes(s.end)]),
      ...d.events.filter((e) => e.date === date && !e.done && e.kind !== "assignment" && e.id !== skip).map((e) => [minutes(e.time), minutes(e.time) + (e.kind === "meeting" ? 60 : 120)]),
    ];
    for (const [a, b, liked] of [[540, 780, 660], [780, 1200, 900]]) {
      let best = -1, score = Infinity;
      for (let t = a; t < b; t += 30) {
        // Half an hour to move between things.
        if (busy.some(([x, y]) => t < y + 30 && x < t + length + 30)) continue;
        const near = busy.length ? Math.min(...busy.map(([x, y]) => (t >= y ? t - y : x - t - length))) : Math.abs(t - liked);
        if (near < score) { score = near; best = t; }
      }
      if (best >= 0 && out.length < 6) out.push({ date, time: hm(best) });
    }
  }
  return out;
}

/** Spreads steps between today and the day before `due`, each on the quietest day of its share of the time. */
export function studyDays(d: Data, today: string, due: string, steps: number) {
  const span = Math.max(1, daysBetween(today, due)), days = Array.from({ length: span }, (_, i) => addDays(today, i));
  const load = (date: string) => {
    const day = parse(date).getDay();
    return d.slots.filter((s) => s.day === day && inSession(d,s,date)).reduce((a, s) => a + (minutes(s.end) - minutes(s.start)) / 60, 0) + d.events.filter((e) => e.date === date && !e.done).length * 2 + d.tasks.filter((t) => t.date === date && !t.done).length;
  };
  return Array.from({ length: steps }, (_, i) => {
    const a = Math.min(span - 1, Math.floor((i * span) / steps)), b = Math.max(a + 1, Math.floor(((i + 1) * span) / steps));
    return days.slice(a, b).reduce((best, x) => (load(x) < load(best) ? x : best));
  });
}

// Student's t for a range that holds 8 times out of 10, by number of marks minus one.
const T80 = [0, 3.078, 1.886, 1.638, 1.533, 1.476, 1.44, 1.415, 1.397, 1.383, 1.372];
export const gradeFor = (mark: number) => GRADES.find((g) => mark >= g[2])![0];
/** Where the final mark may land if the rest goes like the marks so far. Needs three marks. */
export function forecast(c: Row<"courses">) {
  const m = marks(c), known = c.items.filter((i) => i.got !== null && i.outOf > 0), left = 100 - m.done, n = known.length;
  if (n < 3 || left <= 0) return { ready: false as const, more: left <= 0 ? 0 : 3 - n };
  const rate = known.map((i) => (i.got! / i.outOf) * 100), mean = (m.got / m.done) * 100, avg = rate.reduce((a, r) => a + r, 0) / n;
  // Three equal marks do not mean the rest is certain, so the spread is never taken as less than 4 points.
  const sd = Math.max(4, Math.sqrt(rate.reduce((a, r) => a + (r - avg) ** 2, 0) / (n - 1)));
  const parts = [...c.items.filter((i) => i.got === null).map((i) => i.outOf), Math.max(0, 100 - m.planned)].filter((w) => w > 0);
  const share = parts.reduce((a, w) => a + (w / left) ** 2, 0), half = (T80[n - 1] ?? 1.33) * sd * Math.sqrt(1 / n + share);
  const at = (p: number) => m.got + (Math.min(100, Math.max(0, p)) / 100) * left;
  const low = Math.round(at(mean - half)), high = Math.round(at(mean + half));
  return { ready: true as const, low, high, from: gradeFor(low), to: gradeFor(high), n };
}

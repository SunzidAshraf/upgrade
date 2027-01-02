import { occurrences } from "./academic";
import { addDays, minutes, parse } from "./dates";
import { eventShown, eventTitle } from "./logic";
import type { Data, Row } from "./model";

const esc = (s: string) => s.replace(/\\/g, "\\\\").replace(/([;,])/g, "\\$1").replace(/\r?\n/g, "\\n");
/** Calendar lines hold at most 75 bytes; longer ones continue on the next line after a space. */
const fold = (line: string) => {
  const out: string[] = [];
  let part = "", size = 0;
  for (const c of line) {
    const n = new TextEncoder().encode(c).length;
    if (size + n > 74) { out.push(part); part = " "; size = 1; }
    part += c; size += n;
  }
  return [...out, part].join("\r\n");
};
const stamp = (date: string, time: string) => `${date.replace(/-/g, "")}T${time.replace(":", "")}00`;
const alarm = (mins: number, text: string) => ["BEGIN:VALARM", "ACTION:DISPLAY", `DESCRIPTION:${esc(text)}`, `TRIGGER:-PT${mins}M`, "END:VALARM"];

/** Where the weekly classes stop: the first final exam date ahead, or 16 weeks from now. */
export const classesEnd = (d: Data, today: string) =>
  d.dates.filter((x) => x.date > today && /final/i.test(x.title)).map((x) => x.date).sort()[0] ?? addDays(today, 112);

/** Classes, meetings, exams and deadlines as a calendar file. Times have no zone, so 6:30 PM stays 6:30 PM. */
export function calendarFile(d: Data, today: string, until: string, alarms: boolean, now = new Date()) {
  const s = d.settings[0], made = now.toISOString().replace(/[-:]|\.\d+/g, ""), out: string[] = [];
  let count = 0;
  const add = (id: string, title: string, place: string, lines: string[], alerts: number[]) => {
    count++;
    out.push("BEGIN:VEVENT", `UID:${esc(id)}@upgrade`, `DTSTAMP:${made}`, ...lines, `SUMMARY:${esc(title)}`, ...(place ? [`LOCATION:${esc(place)}`] : []), ...(alarms ? alerts.flatMap((m) => alarm(m, title)) : []), "END:VEVENT");
  };
  if (!s.hidden.includes("week"))
    for (const c of d.slots) {
      if (c.termId || c.once || c.skip) {
        for (const date of occurrences(d,c,today,until))
          add(c.id+"-"+date,c.title,c.place,[`DTSTART:${stamp(date,c.start)}`,`DTEND:${stamp(date,c.end)}`],[60]);
        continue;
      }
      const first = addDays(today, (c.day - parse(today).getDay() + 7) % 7);
      if (first > until) continue;
      add(c.id, c.title, c.place, [`DTSTART:${stamp(first, c.start)}`, `DTEND:${stamp(first, c.end)}`, `RRULE:FREQ=WEEKLY;UNTIL=${stamp(until, "23:59")}`], [60]);
    }
  for (const e of d.events) {
    if (e.done || e.date < today || !eventShown(e, d, s.hidden)) continue;
    const dayBefore = 1440 + minutes(e.time) - minutes(s.dayBefore);
    add(e.id, title(e, d), e.place, [`DTSTART:${stamp(e.date, e.time)}`, ...(e.kind === "assignment" ? [] : ["DURATION:PT1H"])], e.kind === "meeting" || e.kind === "duty" ? [dayBefore, 60] : [dayBefore]);
  }
  const text = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//UpGrade//UpGrade//EN", "CALSCALE:GREGORIAN", "X-WR-CALNAME:UpGrade", ...out, "END:VCALENDAR"].map(fold).join("\r\n") + "\r\n";
  return { text, count };
}
const title = (e: Row<"events">, d: Data) => `${{ meeting: "", exam: "Exam: ", duty: "Exam duty: ", assignment: "Due: " }[e.kind]}${eventTitle(e, d)}`;

/** Read single all-day events only. Never infer the timezone of a timed event. */
export function academicDates(text:string){
  const dates=new Map<string,{title:string;date:string}>();
  for(const block of text.replace(/\r?\n[ \t]/g,"").replaceAll("\r","").split("BEGIN:VEVENT").slice(1)){
    const entry=block.split("END:VEVENT")[0];
    if(/^RRULE:|^STATUS:CANCELLED/m.test(entry))continue;
    const match=entry.match(/^DTSTART(?:;VALUE=DATE)?:(\d{4})(\d\d)(\d\d)$/m);
    const title=entry.match(/^SUMMARY(?:;[^:]*)?:(.+)$/m)?.[1].replace(/\\([,;])/g,"$1").trim();
    if(!match||!title||title.length>300)continue;
    const date=match.slice(1).join("-");
    if(addDays(date,0)===date)dates.set(date+title,{date,title});
  }
  return [...dates.values()];
}

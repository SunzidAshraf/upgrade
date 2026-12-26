// Dates are local "YYYY-MM-DD" strings and times are "HH:MM", so nothing shifts between time zones.
const two = (n: number) => String(n).padStart(2, "0");
export const iso = (d: Date) => `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
export const parse = (date: string, time = "00:00") => {
  const [y, m, d] = date.split("-").map(Number);
  const [h, min] = time.split(":").map(Number);
  return new Date(y, m - 1, d, h, min);
};
export const addDays = (date: string, n: number) => {
  const d = parse(date);
  d.setDate(d.getDate() + n);
  return iso(d);
};
export const daysBetween = (from: string, to: string) => {
  const u = (s: string) => {
    const [y, m, d] = s.split("-").map(Number);
    return Date.UTC(y, m - 1, d);
  };
  return Math.round((u(to) - u(from)) / 864e5);
};
export const minutes = (t: string) => {
  const [h, m] = t.split(":").map(Number);
  return h * 60 + m;
};
export const clock = (t: string) => {
  if (!t) return "";
  const [h, m] = t.split(":").map(Number);
  return `${h % 12 || 12}:${two(m)} ${h < 12 ? "AM" : "PM"}`;
};
export const monthShort = (date: string) =>
  ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][parse(date).getMonth()];
export const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
/** "Mon 1 Mar", with the year when it is not this year. */
export const dayLabel = (date: string, today: string) => {
  if (!date) return "No date";
  const g = daysBetween(today, date);
  if (g === 0) return "Today";
  if (g === 1) return "Tomorrow";
  if (g === -1) return "Yesterday";
  const d = parse(date);
  const year = d.getFullYear() === parse(today).getFullYear() ? "" : ` ${d.getFullYear()}`;
  return `${DAYS[d.getDay()].slice(0, 3)} ${d.getDate()} ${monthShort(date)}${year}`;
};
/** The same label for the middle of a sentence: "today", but still "Mon 1 Mar". */
export const dayInline = (date: string, today: string) => dayLabel(date, today).replace(/^(Today|Tomorrow|Yesterday)$/, (w) => w.toLowerCase());
export const relative = (date: string, today: string) => {
  const g = daysBetween(today, date);
  if (g === 0) return "Today";
  if (g === 1) return "Tomorrow";
  if (g === -1) return "Yesterday";
  return g > 0 ? `In ${g} days` : `${-g} days ago`;
};
export const longDay = (date: string) => {
  const d = parse(date);
  return `${DAYS[d.getDay()]}, ${d.getDate()} ${d.toLocaleDateString("en-GB", { month: "long" })}`;
};
export const countdown = (mins: number) => {
  if (mins < 1) return "now";
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return `in ${[h ? `${h} h` : "", m ? `${m} min` : ""].filter(Boolean).join(" ")}`;
};
/** "8 Feb 2027", for reports that are read on another day. */
export const fullDay = (date: string) => `${parse(date).getDate()} ${monthShort(date)} ${parse(date).getFullYear()}`;

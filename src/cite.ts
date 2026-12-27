import type { Row } from "./model";
import { html, oneLine, tex } from "./tables";

type Reading = Row<"readings">;
/** “He et al., 2016”, from names written with commas between them. */
export function cite(r: Pick<Reading, "authors" | "year">) {
  const names = r.authors.split(/\s*[,;]\s*|\s+and\s+|\s*&\s*/).filter(Boolean), last = (n: string) => n.split(/\s+/).pop()!;
  const who = !names.length ? "" : /et al/i.test(r.authors) ? `${last(names[0].replace(/\s*et al\.?.*/i, ""))} et al.` : names.length === 1 ? last(names[0]) : names.length === 2 ? `${last(names[0])} and ${last(names[1])}` : `${last(names[0])} et al.`;
  return [who, r.year].filter(Boolean).join(", ");
}
const ACCENTS: Record<string, string> = { "'": "\u0301", "`": "\u0300", "^": "\u0302", '"': "\u0308", "~": "\u0303", c: "\u0327", v: "\u030c", "=": "\u0304", ".": "\u0307", u: "\u0306", H: "\u030b", k: "\u0328" };
const words = (s: string) => s
  .replace(/\\(['`^"~=.]|[cvuHk](?![a-zA-Z]))\s*\{?\\?([a-zA-Z])\}?/g, (_, a: string, c: string) => (c + ACCENTS[a]).normalize("NFC"))
  .replace(/\\(ss|o|O|l|L|ae|AE|aa|AA)(?![a-zA-Z])\s*(?:\{\})?/g, (_, k: string) => ({ ss: "ß", o: "ø", O: "Ø", l: "ł", L: "Ł", ae: "æ", AE: "Æ", aa: "å", AA: "Å" })[k]!)
  .replace(/\\([%&_#$])/g, "$1").replace(/\\[a-zA-Z]+\s*/g, "").replace(/[{}]/g, "").replace(/---?/g, "–").replace(/~/g, " ").replace(/\s+/g, " ").trim();

export type Found = { title: string; authors: string; year: string; url: string };
/** Reads BibTeX, the format that Google Scholar, Zotero and most journals give under “Cite”. */
export function readBib(text: string): Found[] {
  const out: Found[] = [];
  for (const m of text.matchAll(/@(\w+)\s*\{\s*[^,{}\s]*\s*,/g)) {
    if (/^(comment|string|preamble)$/i.test(m[1])) continue;
    const f: Record<string, string> = {};
    let i = m.index + m[0].length;
    while (i < text.length) {
      const k = /^[\s,]*([\w-]+)\s*=\s*/.exec(text.slice(i, i + 200));
      if (!k) break;
      i += k[0].length;
      const open = text[i];
      let value = "";
      if (open === "{" || open === '"') {
        let depth = 0, j = i + 1;
        for (; j < text.length; j++) {
          if (text[j] === "\\") { j++; continue; }
          if (open === '"' ? text[j] === '"' && !depth : text[j] === "}" && !depth) break;
          if (text[j] === "{") depth++; else if (text[j] === "}") depth--;
        }
        value = text.slice(i + 1, j); i = j + 1;
      } else { const n = /^[^,}\s]*/.exec(text.slice(i, i + 100))![0]; value = n; i += n.length || 1; }
      f[k[1].toLowerCase()] = value;
    }
    const title = words(f.title ?? "").slice(0, 300);
    if (!title) continue;
    const authors = (f.author ?? "").split(/\s+and\s+/i).map((a) => { const [last, ...first] = words(a).split(/\s*,\s*/); return /^others$/i.test(last) ? "" : [...first.reverse(), last].join(" ").trim(); }).filter(Boolean);
    const doi = words(f.doi ?? "").replace(/^https?:\/\/(dx\.)?doi\.org\//i, ""), url = (f.url ?? "").replace(/[{}]/g, "").replace(/\\([_%&#~])/g, "$1").trim();
    out.push({ title, authors: (/\band\s+others\b/i.test(f.author ?? "") ? [`${authors[0] ?? ""} et al.`.trim()] : authors).join(", ").slice(0, 1000), year: words(f.year ?? f.date ?? "").slice(0, 4), url: /^https?:\/\//i.test(url) ? url.slice(0, 2000) : doi ? `https://doi.org/${doi}` : "" });
  }
  return out;
}
/** Papers you have read, as a table for the related work chapter. */
export function readingTable(l: Reading[]) {
  const rows = l.map((r) => [cite(r) || "–", r.title, oneLine(r.note) || "–"]), head = ["Paper", "Title", "What it found"], cell = (t: string, s: string) => `<${t} style="border:1px solid #999;padding:4px 8px;text-align:left;vertical-align:top">${html(s)}</${t}>`;
  return {
    latex: ["\\begin{table}[ht]", "\\centering", "\\begin{tabular}{p{3cm}p{5cm}p{6cm}}", "\\hline", `${head.join(" & ")} \\\\`, "\\hline", ...rows.map((r) => `${r.map((x) => (x === "–" ? "--" : tex(x))).join(" & ")} \\\\`), "\\hline", "\\end{tabular}", "\\caption{Related work.}", "\\label{tab:related-work}", "\\end{table}"].join("\n"),
    word: { html: `<table style="border-collapse:collapse"><tr>${head.map((h) => cell("th", h)).join("")}</tr>${rows.map((r) => `<tr>${r.map((x) => cell("td", x)).join("")}</tr>`).join("")}</table>`, text: [head, ...rows].map((r) => r.join("\t")).join("\n") },
  };
}

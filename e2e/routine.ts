/** A small PDF of a made-up routine, laid out like the university's: course names first, then the times. */
export function routinePdf(rows = 30) {
  const pages: string[] = ["", ""], put = (p: number, x: number, y: number, s: string) => { pages[p] += `BT /F1 9 Tf ${x} ${y} Td (${s}) Tj ET\n`; };
  const days = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Saturday"];
  for (let i = 0; i < rows; i++) {
    const code = `TST${701 + i}`, y = 780 - i * 20;
    put(0, 84, y, code); put(0, 136, y, i === 1 ? "GeneraYve Machine Learning" : `Made-up Course ${i + 1}`); put(0, 313, y, `Teacher ${i + 1}`);
    put(1, 127, y, String(i + 1)); put(1, 169, y, code); put(1, 246, y, `T${i + 1}`); put(1, 303, y, days[i % 6]); put(1, 368, y, "6:30pm");
  }
  const body = (s: string) => `<< /Length ${s.length} >>\nstream\n${s}endstream`;
  const objects = ["<< /Type /Catalog /Pages 2 0 R >>", "<< /Type /Pages /Kids [3 0 R 4 0 R] /Count 2 >>", ...[6, 7].map((n) => `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 5 0 R >> >> /Contents ${n} 0 R >>`), "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>", ...pages.map(body)];
  let out = "%PDF-1.4\n";
  const at = objects.map((o, i) => { const n = out.length; out += `${i + 1} 0 obj\n${o}\nendobj\n`; return n; }), start = out.length;
  out += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${at.map((n) => `${String(n).padStart(10, "0")} 00000 n \n`).join("")}trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${start}\n%%EOF`;
  return { name: "routine.pdf", mimeType: "application/pdf", buffer: Buffer.from(out, "latin1") };
}

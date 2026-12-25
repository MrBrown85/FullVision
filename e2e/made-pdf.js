/** A PDF made here, for a test to hand to the app: Playwright makes them in Chromium alone. Each page has its size in
 * points, a line for each of its `words`, and black `squares`, as [x, y, side] from its top left corner. */
export function madePdf(sheets) {
  const first = 4; // after the catalogue, the list of pages and the typeface
  const drawn = ({ tall = 792, words = [], squares = [] }) =>
    [
      ...words.map((line, at) => `BT /F1 14 Tf 72 ${tall - 90 - at * 24} Td (${line}) Tj ET`),
      ...squares.map(([x, y, side]) => `${x} ${tall - y - side} ${side} ${side} re f`),
    ].join('\n');
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    `<< /Type /Pages /Count ${sheets.length} /Kids [${sheets.map((_, at) => `${first + at * 2} 0 R`).join(' ')}] >>`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
    ...sheets.flatMap((sheet, at) => {
      const { wide = 612, tall = 792 } = sheet;
      const text = drawn(sheet);
      return [
        `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${wide} ${tall}] /Contents ${first + at * 2 + 1} 0 R ` +
          '/Resources << /Font << /F1 3 0 R >> >> >>',
        `<< /Length ${text.length} >>\nstream\n${text}\nendstream`,
      ];
    }),
  ];
  let file = '%PDF-1.4\n';
  const places = objects.map((object, at) => {
    const place = file.length;
    file += `${at + 1} 0 obj\n${object}\nendobj\n`;
    return `${String(place).padStart(10, '0')} 00000 n \n`;
  });
  const end = file.length;
  file += `xref\n0 ${places.length + 1}\n0000000000 65535 f \n${places.join('')}`;
  file += `trailer\n<< /Size ${places.length + 1} /Root 1 0 R >>\nstartxref\n${end}\n%%EOF\n`;
  return Buffer.from(file, 'latin1');
}

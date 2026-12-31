/**
 * Who can see what: a printed QR code, read back off the paper as a phone's camera reads it, opens the page of the student
 * whose name is beside it and no one else's. A student's card, a sticker on their paper, and the Student Page code on a
 * report, which names nobody. The cards and the stickers are the live site's (data-api/). The old computer app's tests did the
 * same until Dec 29, 2026 (student-cards.test.js "the QR opens the student page", scan-labels-sheet.test.js,
 * e2e/one-report-student-page.spec.js).
 */
import './setup.js';
import { createRequire } from 'node:module';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { closePage, openPage, useDoor } from './helpers/student-cards-page.js';
import { cardServer, CLASS, settle, student } from './helpers/student-cards-server.js';
import { openOnDoor, studentNamed } from './helpers/class-on-door.js';
import { openStudentPage } from './helpers/student-page-context.js';

vi.mock('../data-api/cards.ts', async real => (await import('./helpers/student-cards-page.js')).switched(await real()));

const jsQR = createRequire(import.meta.url)('../vendor/jsqr/jsQR.js');

/** What the squares of a drawn code say, from a picture of them with white all round. Each square is M<x> <y>h1v1h-1z. */
function readBack(svg) {
  const width = Number(/viewBox="0 0 (\d+)/i.exec(svg)[1]);
  const dark = new Set([...svg.matchAll(/M(\d+)[ ,](\d+)h1v1h-1z/g)].map(([, x, y]) => `${x} ${y}`));
  const [side, edge] = [6, 4];
  const across = (width + 2 * edge) * side;
  const data = new Uint8ClampedArray(across * across * 4).fill(255);
  for (let at = 0; at < across * across; at += 1) {
    const [x, y] = [at % across, Math.floor(at / across)].map(pixel => Math.floor(pixel / side) - edge);
    if (dark.has(`${x} ${y}`)) data.fill(0, at * 4, at * 4 + 3);
  }
  return jsQR(data, across, across)?.data ?? null;
}

const [ana, ben, cam] = [student(11, 'Ana', 'Abel'), student(12, 'Ben', 'Byrne'), student(13, 'Cam', 'Cole')];
const STUDENTS = [ana, ben, cam];
const nameOf = ({ firstName, lastName }) => `${firstName} ${lastName}`;

describe('a student’s card', () => {
  afterEach(() => {
    closePage();
    vi.restoreAllMocks();
  });

  it('opens the page of the student named on it, at the address with the code after the #', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const server = await cardServer(STUDENTS);
    const page = await openPage({ server, students: STUDENTS });
    await useDoor('data-api/cards.ts');
    await page.show();
    page.press('Make and Print 3 Cards');
    await settle();
    const read = page.squares.map(({ name, svg }) => [name, readBack(svg)]);
    await page.close();
    expect(page.errors).toEqual([]);

    expect(read.map(([name]) => name)).toEqual(STUDENTS.map(nameOf));
    const students = openStudentPage();
    for (const [at, [, address]] of read.entries()) {
      const [site, code] = address.split('#');
      expect(site).toBe('https://fullvision.ca/s/');
      // The student page takes it for a card's code, and the server opens that student's page with it.
      const cleaned = students.run(`StudentPage.cleanCode(decodeURIComponent(${JSON.stringify(code)}))`);
      expect(students.run(`StudentPage.isCode(${JSON.stringify(cleaned)})`)).toBe(true);
      expect(server.opens(cleaned)).toBe(STUDENTS[at].id);
    }
  });
});

describe('a sticker', () => {
  it('names the student whose sheet it is on, and after a new code the old one names nobody', async () => {
    await import('../shared/scan-label-look.js');
    const { ScanLabelRead } = await import('../shared/scan-label-read.ts');
    const { StickerSheet } = await import('../features/class-settings/web/StickerSheet.tsx');
    const { askForStickers, newSticker } = await import('../data-api/stickerSheets.ts');
    const { readStickerCodes } = await import('../data-api/stickers.ts');
    const things = STUDENTS.flatMap(({ id, firstName, lastName }) => studentNamed(id, firstName, lastName));
    await openOnDoor({ id: CLASS, fields: { name: 'Science 8', grade: '8' }, things });

    /** The first and the last sticker on a student's sheet, read. */
    const sheet = (whose, code) => {
      const of = { name: 'Science 8', block: '' };
      const html = renderToStaticMarkup(createElement(StickerSheet, { of, student: whose, code, isPlain: false }));
      const all = html.match(/<svg.*?<\/svg>/g);
      expect(all).toHaveLength(80);
      return [readBack(all[0]), readBack(all[79])];
    };
    /** Whose paper each is on, as Split the Scan has it. */
    const whose = async stickers => {
      const labels = (await readStickerCodes([CLASS])).map(({ code, studentId, isRetired }) => ({
        ...{ code, enrollment_id: studentId, retired: isRetired },
      }));
      const reads = stickers.map(text => {
        expect(text).toMatch(/^FVS[0-9A-Z]{12}$/);
        return { code: text.slice(3) };
      });
      return ScanLabelRead.resolve(reads, labels, STUDENTS).pieces.map(({ sid, why }) => sid ?? why);
    };

    const { codes } = await askForStickers(CLASS);
    const sheets = STUDENTS.map(each => sheet(each, codes.get(each.id)));
    for (const [first, last] of sheets) expect(last).toBe(first);
    const old = sheets.map(([first]) => first);
    expect(await whose(old)).toEqual(STUDENTS.map(({ id }) => id));

    const { code } = await newSticker(CLASS, ben.id);
    expect(await whose(old)).toEqual([ana.id, 'retired', cam.id]);
    expect(await whose([sheet(ben, code)[0]])).toEqual([ben.id]);
  });
});

it('the code on a report opens the Student Page, and is nobody’s', async () => {
  const { StudentPageCode } = await import('../features/print-reports/web/StudentPageCode.tsx');
  expect(readBack(renderToStaticMarkup(createElement(StudentPageCode)))).toBe('HTTPS://FULLVISION.CA/S');
});

// @ts-check
/* split-scan-pictures.ts — Split a Scan's pictures: each page small, the top of each piece, where the name is written, and
   a page turned. They are held in memory only and let go as the screen closes. */
import { topOf, turnPage, type WorkPage } from '../data-api/workPages.ts';
import type { ScanState } from './split-scan-model.ts';

function urlOf(blob: Blob | null): string {
  try {
    return blob ? URL.createObjectURL(blob) : '';
  } catch (e) {
    return '';
  }
}

const isClosed = (s: ScanState): boolean => s.open.signal.aborted;
// Every page of the scan came from data-api/workPages.ts.
const whole = (page: AwsPage) => page as AwsPage & WorkPage;

export function thumbOf(s: ScanState, no: number): string {
  const p = s.m && s.m.page(no);
  if (!p) return '';
  const held = s.thumbs[no];
  if (held && held.page === p.page) return held.url;
  if (held) URL.revokeObjectURL(held.url);
  const url = urlOf(p.page.thumb);
  s.thumbs[no] = { page: p.page, url };
  return url;
}

export function letGoPictures(s: ScanState, nos?: readonly (string | number)[]) {
  (nos || Object.keys(s.thumbs).concat(Object.keys(s.crops))).forEach(no => {
    [s.thumbs[no], s.crops[no]].forEach(held => held && held.url && URL.revokeObjectURL(held.url));
    delete s.thumbs[no];
    delete s.crops[no];
  });
}

// Each piece's first page, one at a time; a card drawn meanwhile shows the thumbnail.
export async function makeCrops(s: ScanState): Promise<void> {
  if (isClosed(s) || s.cropping || !s.m) return;
  const want = s.m.pieces().find(({ first }) => {
    const [c, page] = [s.crops[first], s.m.page(first)?.page];
    return !(c && (c.page === page || c.failed === page));
  });
  if (!want) return;
  const no = want.first;
  const { page } = s.m.page(no) as AwsSlot;
  s.cropping = true;
  const blob = await topOf(whole(page));
  s.cropping = false;
  if (isClosed(s) || !s.m) return;
  if (s.m.page(no)?.page === page) {
    if (s.crops[no]?.url) URL.revokeObjectURL(s.crops[no].url);
    s.crops[no] = blob ? { page, url: urlOf(blob) } : { page: null, failed: page, url: '' };
    const img = s.root.querySelector('img[data-crop="' + no + '"]');
    if (img && blob) {
      img.setAttribute('src', s.crops[no].url);
      img.classList.remove('is-thumb');
    }
  }
  return makeCrops(s);
}

/** A page turned a quarter turn clockwise, in its own place. */
export async function turn(s: ScanState, no: number, draw: () => void): Promise<void> {
  const was = s.phase === 'split' && !s.turning[no] ? s.m.page(no)?.page : null;
  if (!was) return;
  s.turning[no] = true;
  draw();
  const page = await turnPage(whole(was), 'quarter');
  if (isClosed(s) || !s.m) return;
  delete s.turning[no];
  if (page && s.m.page(no)?.page === was) {
    s.m.setPage(no, { ...page, name: was.name });
    letGoPictures(s, [no]);
  } else if (!page) s.note = 'That page couldn’t be turned. Try again.';
  draw();
  makeCrops(s);
}

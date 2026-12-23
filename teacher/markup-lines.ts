// @ts-check
/* markup-lines.ts — two small answers for the desktop's Mark Up (teacher/markup.ts). */

/** What a save that didn't go through says, by the server's answer. */
export function answerLine(res: { result: string }): string {
  if (res.result === 'not_available') return 'Mark Up is not on for this class.';
  if (res.result === 'not_found') return 'This page is no longer handed in, so its marks can’t be saved.';
  return 'These marks couldn’t be saved. Try again.';
}

/** Where a place on the page falls across the screen once the page is turned t degrees. */
export function across(x: number, y: number, t: number): number {
  return t === 90 ? 1 - y : t === 180 ? 1 - x : t === 270 ? y : x;
}

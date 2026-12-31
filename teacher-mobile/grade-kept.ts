// @ts-check
/* grade-kept.ts — a .doc or Pages file a student handed in as it is, on the phone's grading card (Colin, Dec 1
   2026: "Pages and .doc files are kept for you as downloads too ... you can't comment on those in FullVision";
   docs/status/word-files.md). The desktop grader's pane in the phone's card: what it is, a plain line that it
   can't be marked up, and its download. The file is only ever saved to the device, never shown. Never behind a flag: a
   kept file that exists always shows. teacher-mobile/grade-writing.ts puts it on the card where writing would be (html);
   the card's line says what came in ("Sent Dec 1 · Pages File"). */
import { toClassId, toHandInId } from '../data-api/ids.ts';
import { openFile } from '../data-api/workFiles.ts';
import type { SafeHtml } from '../shared/html.ts';
import { html } from '../shared/html.ts';

const DOWN_ICON = html`<path d="M12 4v11"/><path d="M7 10l5 5 5-5"/><path d="M5 20h14"/>`;
const DOC_ICON = html`<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5"/><path d="M9 13h6M9 17h4"/>`;

const _icon = (paths: SafeHtml) =>
  html`<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${paths}</svg>`;

/** Whether what came in is a kept file. */
const has = (sub: PhoneWorkAnswer | null | undefined) => !!sub?.keptFile;

/** The kept file's place on a card. */
function kept(cid: string, sub: PhoneWorkAnswer | null | undefined) {
  if (!sub?.keptFile) return '';
  const { id, what, app, button } = sub.keptFile;
  return String(
    html`<section class="m-kept" aria-label="${what}"><h3 class="m-kept-what"><span class="m-kept-icon">${_icon(DOC_ICON)}</span>${what}</h3><p class="m-kept-line">It can’t be marked up in FullVision. Download it to read it in ${app}.</p><button type="button" class="m-kept-get" data-kept-cid="${cid}" data-kept-sub="${id}" data-kept-says="${button}">${_icon(DOWN_ICON)}<span>${button}</span></button></section>`,
  );
}

/** The tap on Download: a link the browser saves from, let go once it has. */
async function save(button: HTMLButtonElement) {
  const { keptCid = '', keptSub = '', keptSays = '' } = button.dataset;
  button.disabled = true;
  const file = await openFile(toClassId(keptCid), toHandInId(keptSub));
  button.disabled = false;
  const words = button.querySelector('span');
  if (words) words.textContent = file ? keptSays : 'It Didn’t Download. Try Again';
  if (!file) return;
  const link = document.createElement('a');
  link.href = file.address;
  link.download = file.name;
  link.rel = 'noopener';
  document.body.append(link);
  link.click();
  link.remove();
  if (file.isHere) setTimeout(() => URL.revokeObjectURL(file.address), 60_000);
}

document.addEventListener('click', e => {
  const button = (e.target as Element | null)?.closest?.<HTMLButtonElement>('button.m-kept-get');
  if (button && !button.disabled) save(button).catch(reportError);
});

export const MKeptFile = { has, html: kept };

window.MKeptFile = MKeptFile; // bridge until the classic files that read it import it

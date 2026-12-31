// @ts-check
/* private-words.ts: the words of a Concern, a Note or anything from a reflection, on the phone. They wait for Show, as on
   the computer, because others may see the screen. A tap changes every place on screen that says that note's words. */
import { openClassId } from '../data-api/open.ts';
import { toClassId } from '../data-api/ids.ts';
import type { NoteCard } from '../features/observations/model/feed.ts';
import type { SafeHtml } from '../shared/html.ts';
import { html, setHtml } from '../shared/html.ts';
import { LABELS } from '../ui/labels.ts';
import { redrawFollowUps } from './observe-follow-ups.ts';
import { findNote, readNotes, toggleWords } from './observe-notes.ts';

const buttonHtml = ({ name, isCovered }: NoteCard): SafeHtml => {
  const does = isCovered ? LABELS.show : LABELS.hide;
  return html`<button type="button" class="m-pw-toggle" data-pw-toggle aria-label="${does} Note About ${name}">${does}</button>`;
};

const insideHtml = (card: NoteCard): SafeHtml =>
  card.privacy
    ? html`${card.isCovered ? html`<span class="m-pw-hidden">${LABELS.hidden}</span>` : card.text} ${buttonHtml(card)}`
    : html`${card.text}`;

/** A note's words, or that they are hidden. */
export const wordsHtml = (card: NoteCard, look: string): SafeHtml =>
  html`<div class="${look}" data-pw-sid="${card.studentId}" data-pw-id="${card.id}">${insideHtml(card)}</div>`;

/** In the sheet that edits a hidden note, in place of its box. */
export const coveredBoxHtml = (card: NoteCard): SafeHtml =>
  html`<div class="m-pw-box" data-pw-box data-pw-sid="${card.studentId}" data-pw-id="${card.id}">${insideHtml(card)}</div>`;

/** Shows the words, or hides them. */
export function toggle(button: Element): void {
  const place = button.closest<HTMLElement>('[data-pw-id]');
  const cid = openClassId();
  const [studentId = '', id = ''] = [place?.dataset['pwSid'], place?.dataset['pwId']];
  const note = findNote(readNotes(cid), studentId, id);
  if (!note || !cid) return;
  toggleWords(note);
  const card = readNotes(cid).toCard(note);
  for (const each of document.querySelectorAll<HTMLElement>('[data-pw-id]')) {
    if (each.dataset['pwId'] !== id || each.dataset['pwSid'] !== studentId) continue;
    if (!each.hasAttribute('data-pw-box')) setHtml(each, insideHtml(card));
    else if (!card.isCovered) {
      const box = document.getElementById('m-obs-text');
      each.remove();
      box?.removeAttribute('hidden');
      box?.focus?.({ preventScroll: true });
    }
  }
  redrawFollowUps(toClassId(cid), note.id);
}

/** Every tap on Show or Hide. In the capture phase, so it never also opens the card under it. */
function watchShow(page: Document): void {
  page.addEventListener(
    'click',
    event => {
      const button = event.target instanceof Element && event.target.closest('[data-pw-toggle]');
      if (!button) return;
      event.stopPropagation();
      event.preventDefault();
      toggle(button);
    },
    true,
  );
}

watchShow(document);

// @ts-check
/* split-scan-names.ts — the name boxes of Split a Scan. A name is taken only when it is certain: Return takes a student only
   when the letters fit exactly one; otherwise those who fit are buttons to tap. Return in an empty box takes no one. */
import { html } from '../shared/html.ts';
import { AddWorkSplitModel } from '../teacher/add-work-split-model.ts';
import { MSplitScanModel, type ScanState } from './split-scan-model.ts';

const MOST_FITS = 5;

/** Puts a student on a piece, or '' for no one. */
type Commit = (at: number, sid: string) => void;

export const nameInput = (s: ScanState, at: number) => s.root.querySelector<HTMLInputElement>('#m-ss-name-' + at);

const isNameBox = (t: EventTarget | null): t is HTMLInputElement =>
  t instanceof HTMLInputElement && t.classList.contains('m-ss-name');
const pieceOf = (s: ScanState, input: HTMLInputElement): AwsPiece | undefined =>
  s.m.pieces()[Number(input.getAttribute('data-at'))];
const nameOn = (s: ScanState, p: AwsPiece | undefined): string =>
  p && p.sid && s.byId[p.sid] ? AddWorkSplitModel.full(s.byId[p.sid]) : '';

/** The piece each other student is already on. */
function usedBut(s: ScanState, exceptAt: number): Record<string, number> {
  const others = s.m.pieces().filter(p => p.sid && p.at !== exceptAt);
  return Object.fromEntries(others.map(p => [p.sid, p.at]));
}

function hideFits(box: HTMLElement | null) {
  if (!box) return;
  box.hidden = true;
  box.replaceChildren();
}

/** The students who fit the letters typed, as buttons under the box. */
export function drawFits(s: ScanState, input: HTMLInputElement) {
  const at = Number(input.getAttribute('data-at'));
  const box = s.root.querySelector<HTMLElement>('#m-ss-fits-' + at);
  if (!box) return;
  const [text, used] = [input.value, usedBut(s, at)];
  const isNew = AddWorkSplitModel.fold(text) && text !== nameOn(s, pieceOf(s, input));
  const fits = isNew ? AddWorkSplitModel.matches(s.list, text, used).slice(0, MOST_FITS) : [];
  if (!fits.length) return hideFits(box);
  const buttons = fits.map(st => {
    const on = used[st.id];
    const where = on === undefined ? '' : html`<span class="m-ss-fit-on"> · on piece ${on + 1}</span>`;
    return html`<button type="button" class="m-ss-fit${where ? ' is-used' : ''}" data-ss="fit" data-at="${at}" data-sid="${st.id}">${AddWorkSplitModel.full(st)}${where}</button>`;
  });
  // html-safe: html`…` escapes
  box.innerHTML = String(html`${buttons}`);
  box.hidden = false;
}

/** To the next piece after `at` with no name (from the top again), else the button. */
export function focusNextUnnamed(s: ScanState, at: number) {
  const pieces = s.m.pieces();
  const next = [...pieces.slice(at + 1), ...pieces.slice(0, at + 1)].find(p => !p.sid);
  const el = next ? nameInput(s, next.at) : s.root.querySelector<HTMLElement>('.m-ss-primary:not(:disabled)');
  if (!el) return;
  el.focus({ preventScroll: true });
  if (el.scrollIntoView) el.scrollIntoView({ block: 'center' });
}

export function onNameTyped(s: ScanState, e: Event) {
  if (s.phase === 'split' && isNameBox(e.target)) drawFits(s, e.target);
}

// Return in a name box: the one student the letters fit, or no one.
export function onNameKey(s: ScanState, e: KeyboardEvent, commit: Commit) {
  const t = e.target;
  if (s.phase !== 'split' || e.key !== 'Enter' || !isNameBox(t)) return;
  e.preventDefault();
  const p = pieceOf(s, t);
  if (!p) return;
  const text = t.value;
  if (!text.trim()) return p.sid ? commit(p.at, '') : focusNextUnnamed(s, p.at);
  if (text === nameOn(s, p)) return focusNextUnnamed(s, p.at);
  const sid = MSplitScanModel.typed(s.list, text);
  if (sid) return commit(p.at, sid);
  // Not certain: the students who fit stay as buttons to tap.
  drawFits(s, t);
}

// Leaving a box half typed puts back the name it had.
export function onNameLeft(s: ScanState, e: FocusEvent) {
  const t = e.target;
  if (s.phase !== 'split' || !isNameBox(t)) return;
  const card = t.closest('.m-ss-card');
  if (card && e.relatedTarget instanceof Node && card.contains(e.relatedTarget)) return;
  t.value = nameOn(s, pieceOf(s, t));
  hideFits(card ? card.querySelector<HTMLElement>('.m-ss-fits') : null);
}

// @ts-check
/* add-work-view.ts — what Add Work on the phone looks like and says: the camera, the sheet for a student who already has
   work in, and why a file or a save was refused. teacher-mobile/add-work.ts holds what is on it. */
import type { WhyNotAdded } from '../data-api/sendWork.ts';
import type { WhyNotMade } from '../data-api/workPages.ts';
import { html, raw, type SafeHtml } from '../shared/html.ts';

const SHUTTER_SVG = raw(
  '<svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/></svg>',
);

export const photosText = (n: number): string => n + (n === 1 ? ' photo' : ' photos');

/* ── What it says ───────────────────────────────────────────── */

const UNUSABLE = "That file couldn't be used. Try another photo.";
/** What a refused file says. Mine except "Save it as a PDF first." (the plan's). */
export const FILE_REFUSED: Readonly<Record<WhyNotMade, string>> = {
  office: 'Save it as a PDF first.',
  locked: 'This PDF has a password. Save a copy without one, then choose it.',
  no_pdf_reader: "PDFs can't be opened right now. Try again when you're online, or take a photo of each page.",
  too_long: 'That PDF is too long to add here.',
  no_heic_reader: 'Take the photo here, or save it as a JPEG first.',
  unreadable: UNUSABLE,
};

/** What a save that was refused says. `first`: the student's first name. */
export function saveRefused(why: WhyNotAdded, room: number, first: string): string {
  if (why === 'too_many_pages') {
    if (room <= 0) return 'This work already has 30 pages, the most it can have.';
    return `Only ${room}${room === 1 ? ' more page fits' : ' more pages fit'}. Work can have 30 pages at most.`;
  }
  if (why === 'storage_full') return 'This phone is full. Free some space, then try again.';
  if (why === 'not_found') return `${first} is no longer in this class.`;
  return "The photos couldn't be kept. Try again.";
}

/* ── The top ────────────────────────────────────────────────── */

export interface AddWorkTop {
  title: string;
  name: string;
  isThenGrade: boolean;
  /** "1 of 9", '' for none. */
  count: string;
}

export const topHtml = ({ title, name, isThenGrade, count }: AddWorkTop): SafeHtml =>
  html`<div class="m-addwork-top"><button type="button" class="m-addwork-close" data-aw="close">${isThenGrade ? 'Cancel' : 'Done'}</button><div class="m-addwork-title" id="m-addwork-title">${title}</div></div><div class="m-addwork-who"><span class="m-addwork-name">${name}</span>${count ? html`<span class="m-addwork-count">${count}</span>` : ''}</div>`;

const messageHtml = (words: string) => html`<div class="m-addwork-msg" role="status">${words}</div>`;

/* ── The camera ─────────────────────────────────────────────── */

export interface AddWorkCamera {
  /** "Olivia M.", for each student to do. Drawn when there is more than one. */
  pile: readonly string[];
  /** Whose turn it is. */
  at: number;
  /** The taken pages' pictures: blob: addresses add-work.ts made. */
  thumbs: readonly string[];
  isFull: boolean;
  busy: boolean;
  msg: string;
  save: string;
}

const pileHtml = ({ pile, at }: AddWorkCamera) =>
  pile.length > 1
    ? html`<div class="m-addwork-pile" aria-label="Students to do next">${pile.map((name, i) => html`<span class="m-addwork-pile-name${i === at ? ' is-now' : ''}${i < at ? ' is-done' : ''}">${name}</span>`)}</div>`
    : '';

const takenHtml = (url: string, i: number) =>
  html`<span class="m-addwork-taken"><img src="${url}" alt="${`Page ${i + 1}, taken`}"><span class="m-addwork-taken-n">${i + 1}</span></span>`;

export function cameraHtml(on: AddWorkCamera): SafeHtml {
  const n = on.thumbs.length;
  const pages = n
    ? html`<div class="m-addwork-pages">${on.thumbs.map(takenHtml)}</div>`
    : html`<div class="m-addwork-empty">Take a photo of each page.</div>`;
  const shutter = on.isFull ? '' : raw(shutterHtml({ label: `Take page ${n + 1}`, busy: on.busy }));
  return html`${pileHtml(on)}<div class="m-addwork-view">${pages}${shutter}</div>${messageHtml(on.msg)}<button type="button" class="m-addwork-save" data-aw="save" ${n && !on.busy ? '' : 'disabled'}>${on.save}</button>`;
}

interface ShutterOpts {
  label?: string;
  busy?: boolean;
  accept?: string;
  multiple?: boolean;
}

/* The round shutter: a label over a file input that opens the phone's own
   camera (capture="environment"). Bulletins' Post a Photo uses it too
   (teacher-mobile/tab-bulletins.ts). opts: label (what a screen reader
   hears), busy, and for another screen accept and multiple (Add Work's
   own: photos or a PDF, several at once). */
export function shutterHtml({ label, accept, multiple, busy }: ShutterOpts = {}): string {
  return String(
    html`<label class="m-addwork-shutter" tabindex="0" aria-label="${label || 'Take a photo'}">${SHUTTER_SVG}<input type="file" class="m-addwork-input" accept="${accept || 'image/*,application/pdf'}" capture="environment" ${multiple === false ? '' : raw('multiple')} ${busy ? raw('disabled') : ''}></label>`,
  );
}

/* ── A student who already has work in ──────────────────────── */

export interface AddWorkConflictView {
  first: string;
  isOnPaper: boolean;
  /** How many photos are in. */
  photos: number;
  /** "Oct 30, 8:41 pm". */
  when: string;
  /** The pictures of photos that came back, to choose for: blob: addresses add-work.ts made. */
  kept: readonly string[];
  busy: boolean;
  msg: string;
}

/** The pages already in: add-work.ts puts the pictures in them. */
const pageHtml = (first: string, i: number) =>
  html`<span class="m-addwork-conflict-page"><img alt="${`${first}’s page ${i + 1}`}" data-work-pic data-aw-page="${i}"></span>`;

/* A white sheet over the camera; only Add as More Pages is the blue
   button, Replace Them and Skip grey side by side (the board "Adding Work
   for a Student Who Already Sent Some"). */
export function conflictHtml({ first, isOnPaper, photos, when, kept, busy, msg }: AddWorkConflictView): SafeHtml {
  const off = busy ? 'disabled' : '';
  const stage = kept.length
    ? html`<div class="m-addwork-stage"><div class="m-addwork-pages">${kept.map(takenHtml)}</div></div>`
    : html`<div class="m-addwork-stage" aria-hidden="true"></div>`;
  const line = isOnPaper ? `${first} handed it in on paper` : `${first} already sent ${photosText(photos)}`;
  const shown = Array.from({ length: Math.min(photos, 6) }, (_, i) => pageHtml(first, i));
  const pages = shown.length ? html`<div class="m-addwork-conflict-pages">${shown}</div>` : '';
  const add = isOnPaper
    ? ''
    : html`<button type="button" class="m-addwork-choice" data-aw="add" ${off}>Add as More Pages</button>`;
  const more = html`<div class="m-addwork-conflict-more"><button type="button" class="m-addwork-choice m-addwork-replace" data-aw="replace" ${off}>Replace Them</button><button type="button" class="m-addwork-choice m-addwork-skip" data-aw="skip" ${off}>Skip ${first}</button></div>`;
  return html`${stage}<div class="m-addwork-conflict" role="group" aria-labelledby="m-addwork-conflict-line"><div class="m-addwork-grabber" aria-hidden="true"></div><div class="m-addwork-conflict-line" id="m-addwork-conflict-line">${line}</div><div class="m-addwork-conflict-row">${pages}<div class="m-addwork-conflict-when">${when}</div></div>${messageHtml(msg)}<div class="m-addwork-conflict-acts">${add}${more}</div></div>`;
}

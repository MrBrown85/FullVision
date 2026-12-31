// @ts-check
/* observe-follow-ups.ts: the follow-ups under an observation, on the phone. The strip at the foot of a card in the Observe
   tab, the list in the observation's sheet, and that sheet's second page, where one is written. They are the teacher's
   alone: never in a report, a grade or a student's page. The computer's are shared/obs-follow-ups.ts.

   Each control carries data-fu-action and is handled here, in the capture phase, so a tap on the strip never also opens
   the card beneath it. */
import type { ClassObservation } from '../data-api/classObservations.ts';
import { openClassId } from '../data-api/open.ts';
import type { FollowUpKind } from '../data-api/followUps.ts';
import { deleteFollowUp, saveFollowUp } from '../data-api/followUps.ts';
import type { ClassId, FollowUpId, ObservationId } from '../data-api/ids.ts';
import { observationIdNow, toFollowUpId, toObservationId } from '../data-api/ids.ts';
import { firstLine } from '../features/observations/model/edit.ts';
import type { NoteCard } from '../features/observations/model/feed.ts';
import { deleteQuestion, FOLLOW_UPS, saysSomething } from '../features/observations/model/followUps.ts';
import type { SafeHtml } from '../shared/html.ts';
import { html, raw, setHtml } from '../shared/html.ts';
import { MComponents as MC } from './components.ts';
import { LABELS } from '../ui/labels.ts';
import { dayWords, findNote, privateLabel, readNotes } from './observe-notes.ts';

/** The one being written. */
interface Writing {
  readonly classId: ClassId;
  readonly note: ClassObservation;
  /** Null for a new one. */
  readonly id: FollowUpId | null;
  readonly from: HTMLElement;
  kind: FollowUpKind | null;
}

/** The observation's sheet, which tab-observe.ts draws. */
interface Sheet {
  readonly open: (classId: ClassId, studentId: string, id: string) => void;
  readonly forget: () => void;
}

let sheet: Sheet | null = null;
let writing: Writing | null = null;
/** The observations whose card shows its follow-ups. */
const opened = new Set<string>();

const GLIDE_MS = 200;
const CHEVRON = raw(
  '<svg class="obs-fu-chev" width="10" height="10" viewBox="0 0 10 10" aria-hidden="true"><path d="M3 2l4 3-4 3" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>',
);

const find = (selector: string) => document.querySelector<HTMLElement>(selector);
const page = () => document.getElementById('m-obs-edit-picker');
const box = () => document.getElementById('obs-fu-text') as HTMLTextAreaElement | null;

/* ── What a card and the sheet show ─────────────────────── */

function listHtml({ id: noteId, followUps, isCovered }: NoteCard): SafeHtml {
  const items = followUps.list.map(
    ({ id, kind, name, day, text }) =>
      html`<li class="obs-fu-item"${kind ? html` data-kind="${kind}"` : ''}><button type="button" class="obs-fu-entry" data-fu-action="edit" data-fu-parent="${noteId}" data-fu-id="${id}" aria-label="Edit follow-up from ${day}"><span class="obs-fu-date">${day}</span>${kind ? html`<span class="obs-fu-kind">${name}</span>` : ''}${isCovered || text ? html`<span class="obs-fu-text">${isCovered ? LABELS.hidden : text}</span>` : ''}</button></li>`,
  );
  return html`<ol class="obs-fu-list" aria-label="Follow-ups">${items}</ol>`;
}

const addHtml = ({ id }: NoteCard) =>
  html`<button type="button" class="obs-add obs-fu-add" data-fu-action="add" data-fu-parent="${id}">+ Follow Up</button>`;

const resolvedHtml = ({ followUps }: NoteCard) =>
  followUps.isResolved
    ? html`<span class="obs-fu-closed" title="This concern has a Resolved follow-up">Resolved</span>`
    : '';

/** "2 follow-ups · last Nov 15" */
function summary({ followUps: { list } }: NoteCard): string {
  return `${list.length} ${list.length === 1 ? 'follow-up' : 'follow-ups'} · last ${list.at(-1)?.day ?? ''}`;
}

function stripHtml(card: NoteCard): SafeHtml {
  const has = card.followUps.list.length > 0;
  const isOpen = has && opened.has(card.id);
  const toggle = has
    ? html`<button type="button" class="obs-fu-toggle" data-fu-action="toggle" data-fu-parent="${card.id}" aria-expanded="${String(isOpen)}">${CHEVRON}${summary(card)}</button>`
    : '';
  const list = isOpen ? html`<div class="obs-fu-tl">${listHtml(card)}</div>` : '';
  return html`<div class="obs-fu-bar">${toggle}${resolvedHtml(card)}${addHtml(card)}</div>${list}`;
}

function panelHtml(card: NoteCard): SafeHtml {
  const list = card.followUps.list.length ? listHtml(card) : html`<div class="obs-fu-none">None yet.</div>`;
  return html`<div class="obs-fu-head"><span class="obs-row-label">Follow-Ups</span>${resolvedHtml(card)}${addHtml(card)}</div>${list}`;
}

/** The strip at the foot of a card. */
export const followUpStrip = (card: NoteCard): SafeHtml =>
  html`<div class="obs-fu" data-fu-block="card" data-fu-parent="${card.id}" data-fu-sid="${card.studentId}">${stripHtml(card)}</div>`;

/** The list in the observation's sheet. */
export const followUpPanel = (card: NoteCard): SafeHtml =>
  html`<div class="obs-fu obs-fu-panel" data-fu-block="panel" data-fu-parent="${card.id}" data-fu-sid="${card.studentId}">${panelHtml(card)}</div>`;

/* ── Drawing in place ───────────────────────────────────── */

/** From one height to the other, then `done`. */
function glide(el: HTMLElement, from: number, to: number, done?: () => void): void {
  const isCalm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (from === to || isCalm) return done?.();
  el.style.overflow = 'hidden';
  const motion = el.animate([{ height: `${from}px` }, { height: `${to}px` }], {
    duration: GLIDE_MS,
    easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)',
  });
  motion.onfinish = motion.oncancel = () => {
    el.style.overflow = '';
    done?.();
  };
}

function redraw(block: HTMLElement, classId: ClassId): void {
  const notes = readNotes(classId);
  const note = findNote(notes, block.dataset['fuSid'] ?? '', block.dataset['fuParent'] ?? '');
  if (note) setHtml(block, (block.dataset['fuBlock'] === 'panel' ? panelHtml : stripHtml)(notes.toCard(note)));
}

/** Each strip and list of one observation, at once: its words were shown or hidden. */
export function redrawFollowUps(classId: ClassId, noteId: ObservationId): void {
  for (const block of document.querySelectorAll<HTMLElement>('[data-fu-block]'))
    if (block.dataset['fuParent'] === noteId) redraw(block, classId);
}

/** Each strip and list of one observation, from its old height to its new one. */
function refresh(classId: ClassId, noteId: ObservationId): void {
  for (const block of document.querySelectorAll<HTMLElement>('[data-fu-block]')) {
    // The server may have named it since it was drawn.
    if (observationIdNow(toObservationId(block.dataset['fuParent'])) !== noteId) continue;
    const from = block.offsetHeight;
    redraw(block, classId);
    glide(block, from, block.offsetHeight);
  }
}

function toggle(classId: ClassId, block: HTMLElement): void {
  const noteId = block.dataset['fuParent'] ?? '';
  const list = () => block.querySelector<HTMLElement>('.obs-fu-tl');
  if (opened.delete(noteId)) {
    const shown = list();
    if (shown) glide(shown, shown.offsetHeight, 0, () => redraw(block, classId));
    return;
  }
  opened.add(noteId);
  redraw(block, classId);
  const shown = list();
  if (shown) glide(shown, 0, shown.scrollHeight);
}

/* ── Writing one: the sheet's second page ───────────────── */

function aboutHtml(note: ClassObservation, { name, typeName, text, isCovered }: NoteCard): SafeHtml {
  const label = privateLabel(note) && raw(' ' + privateLabel(note)); // html-safe: privateLabel is constant markup
  return html`<div class="obs-fu-of"><b>${name}</b> · ${typeName || 'Observation'} · ${dayWords(note)}${label}<div class="obs-fu-of-text">${isCovered ? LABELS.hidden : firstLine(text)}</div></div>`;
}

function formHtml(kind: FollowUpKind | null, text: string): SafeHtml {
  const chips = FOLLOW_UPS.map(
    ({ id, name }) =>
      html`<button type="button" class="obs-fu-chip${kind === id ? ' on' : ''}" data-fu-action="kind" data-fu-kind="${id}" aria-pressed="${String(kind === id)}">${name}</button>`,
  );
  return html`<div class="obs-fu-chips" role="group" aria-label="What happened">${chips}</div><textarea class="obs-note-box obs-fu-textarea" id="obs-fu-text" rows="3" aria-label="Follow-up" placeholder="What happened?">${text}</textarea>`;
}

const canSave = (): boolean => writing !== null && saysSomething({ kind: writing.kind, text: box()?.value ?? '' });
function syncSave(): void {
  const save = find('[data-fu-action="save"]');
  if (save instanceof HTMLButtonElement) save.disabled = !canSave();
}

function write(
  classId: ClassId,
  [studentId, noteId]: readonly [string, string],
  id: FollowUpId | null,
  from: HTMLElement,
): void {
  const notes = readNotes(classId);
  const note = findNote(notes, studentId, noteId);
  const had = note?.followUps.find(each => each.id === id) ?? null;
  const at = page();
  if (!note || !at || (id && !had)) return;
  writing = { classId, note, id, from, kind: had?.kind ?? null };
  at.setAttribute('data-kind', 'follow-up');
  const remove = html`<button type="button" class="m-obs-sheet-delete" data-fu-action="delete">Delete Follow-Up</button>`;
  setHtml(
    at,
    html`<div class="m-edit-top"><button type="button" class="m-edit-cancel" data-fu-action="cancel">‹ Back</button><div class="m-edit-title">${id ? 'Edit Follow-Up' : 'Follow Up'}</div><span class="m-edit-top-sp" aria-hidden="true"></span></div><div class="m-edit-body obs-fu-form">${aboutHtml(note, notes.toCard(note))}${formHtml(writing.kind, had?.text ?? '')}${id ? remove : ''}<button type="button" class="m-btn-primary m-edit-primary" data-fu-action="save">Save</button></div>`,
  );
  const form = find('#m-obs-edit .m-edit-form');
  if (form) form.hidden = true;
  at.hidden = false;
  syncSave();
  (id ? box() : find('.obs-fu-chip'))?.focus();
}

/** Back to the observation, saving nothing. */
function close(): void {
  if (!writing) return;
  const { note, from } = writing;
  writing = null;
  const [at, form] = [page(), find('#m-obs-edit .m-edit-form')];
  if (at) {
    at.hidden = true;
    at.replaceChildren();
    at.removeAttribute('data-kind');
  }
  if (form) form.hidden = false;
  const add = `[data-fu-action="add"][data-fu-parent="${CSS.escape(note.id)}"]`;
  const back = from.isConnected ? from : (find(`#m-obs-edit ${add}`) ?? find(add));
  back?.focus({ preventScroll: true });
}

function save(): void {
  if (!writing || !canSave()) return;
  const { classId, note, id, kind } = writing;
  if (!saveFollowUp(classId, note.id, id, { kind, text: box()?.value ?? '' })) return;
  opened.add(note.id);
  refresh(classId, observationIdNow(note.id));
  close();
}

function pickKind(picked: string | undefined): void {
  if (!writing) return;
  const kind = FOLLOW_UPS.find(({ id }) => id === picked)?.id ?? null;
  writing.kind = writing.kind === kind ? null : kind;
  for (const chip of document.querySelectorAll<HTMLElement>('.obs-fu-chip')) {
    const isOn = chip.dataset['fuKind'] === writing.kind;
    chip.classList.toggle('on', isOn);
    chip.setAttribute('aria-pressed', String(isOn));
  }
  syncSave();
  box()?.focus();
}

/** The question takes the sheet, and the observation's page goes with it. */
function askToDelete(): void {
  if (!writing?.id) return;
  const { classId, note, id } = writing;
  writing = null;
  sheet?.forget();
  const remove = () => {
    deleteFollowUp(classId, note.id, id);
    refresh(classId, observationIdNow(note.id));
  };
  const from = document.activeElement as HTMLElement | null;
  MC.confirmSheet('Delete this follow-up?', 'It is taken off the observation for good.', 'Delete', remove, from);
}

/** Before an observation is deleted: at once when it has no follow-ups, else once the teacher says so. */
export function askWithFollowUps({ followUps }: ClassObservation, proceed: () => void): void {
  const asked = deleteQuestion(followUps.length);
  if (!asked) return proceed();
  MC.confirmSheet(asked.title, asked.message, 'Delete', proceed, document.activeElement as HTMLElement | null);
}

/* ── Taps ───────────────────────────────────────────────── */

function act(control: HTMLElement): void {
  const { fuAction: action, fuParent: noteId = '', fuId, fuKind } = control.dataset;
  const block = control.closest<HTMLElement>('[data-fu-block]');
  const classId = writing?.classId ?? openClassId();
  if (!classId) return;
  if (action === 'toggle' && block) toggle(classId, block);
  else if (block && (action === 'add' || action === 'edit')) {
    const studentId = block.dataset['fuSid'] ?? '';
    // From a card, the observation's sheet opens first.
    if (!page()) sheet?.open(classId, studentId, noteId);
    write(classId, [studentId, noteId], fuId ? toFollowUpId(fuId) : null, control);
  } else if (action === 'kind') pickKind(fuKind);
  else if (action === 'save') save();
  else if (action === 'cancel') close();
  else if (action === 'delete') askToDelete();
}

function onTap(event: Event): void {
  const { target } = event;
  if (!(target instanceof Element)) return;
  const control = target.closest<HTMLElement>('[data-fu-action]');
  if (!control && !target.closest('[data-fu-block]')) return;
  event.stopPropagation(); // nothing in the strip opens the card under it
  if (!control) return;
  event.preventDefault();
  act(control);
}

/** Starts hearing the taps, once. */
export function startFollowUps(observationSheet: Sheet): void {
  sheet = observationSheet;
  document.addEventListener('click', onTap, true);
  document.addEventListener('input', ({ target }) => target === box() && syncSave(), true);
}

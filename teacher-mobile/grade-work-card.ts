// @ts-check
/* grade-work-card.ts — the student's work as the phone draws it: the paper card on the grading screen (the pages edge to
   edge with Mark Up and Full Screen on them, a page count, the student's note), the card with nothing in (Add Work, its
   status track and Grade From Paper), the strip pinned at the top while a card scrolls, and one student's To Grade list.
   The pictures are put in by grade-photos.ts. */

import { toAssessmentId, toClassId, toStudentId } from '../data-api/ids.ts';
import { readAssessment } from '../data-api/assessments.ts';
import { readMarking } from '../data-api/marking.ts';
import { readMark } from '../data-api/marks.ts';
import { html, raw, type SafeHtml } from '../shared/html.ts';
import { keptCells, keptWords } from './add-work-kept.ts';
import { MGradeAudio } from './grade-audio.ts';
import { cellOf, firstNameOf, studentAt } from './grade-shared.ts';
import {
  type ById,
  isMissing,
  lateText,
  notInLine,
  sentLine,
  shownOn,
  studentList,
  takes,
  work,
} from './grade-work-in.ts';
import { MGradeWriting } from './grade-writing.ts';

const CAMERA_SVG = raw(
  '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/></svg>',
);
const FULL_SVG = raw(
  '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/></svg>',
);
const PENCIL_SVG = raw(
  '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 20l1-4L16 5l3 3L8 19z"/><path d="M14 7l3 3"/></svg>',
);
const UP_SVG = raw(
  '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 15l6-6 6 6"/></svg>',
);
const DOWN_SVG = raw(
  '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>',
);

type Unit = PhoneGradeUnit | null | undefined;
type One = { id: string };

const nameFor = (cid: string, sid: string) => firstNameOf(studentAt(cid, sid));

/* ── The card ───────────────────────────────────────────────── */

/** The whole page, its small picture first; or, in the pinned strip, the small one alone. */
const pageImg = (alt: string, i: number, isWhole: boolean) =>
  html`<img alt="${alt}" data-work-pic data-fv-page="${i}" ${isWhole ? raw('data-work-which="page" data-work-first="thumb"') : ''}>`;

function pagesHtml(cid: string, sid: string, aid: string, count: number): SafeHtml {
  const first = nameFor(cid, sid);
  const pages = Array.from(
    { length: count },
    (_, i) => html`<div class="m-work-page">${pageImg(`Page ${i + 1} of ${first}’s work`, i, true)}</div>`,
  );
  const mark =
    window.MMarkUp && MMarkUp.can(cid, aid, sid, 0)
      ? html`<button type="button" class="m-work-tool m-work-markup" data-action="m-markup-open" data-sid="${sid}" data-aid="${aid}" data-page="0" aria-label="Mark Up">${PENCIL_SVG}</button>`
      : '';
  return html`<div class="m-work-pages" data-action="m-work-full"><div class="m-work-scroller">${pages}</div>${count > 1 ? html`<span class="m-work-count">1 of ${count}</span>` : ''}${mark}<button type="button" class="m-work-tool m-work-full" data-action="m-work-full" aria-label="Full Screen">${FULL_SVG}</button></div>`;
}

/** opts.chips: the chips row, drawn first; opts.status: the status track for a card with nothing in. Both are the
    grader's own checked markup. '' where the card shows no work. */
export function cardHtml(cid: string, a: One, st: One, unit: Unit, opts?: { chips?: string; status?: string }) {
  const at = shownOn(cid, a, st, unit);
  if (!at) return '';
  const { sent, daysLate } = at;
  // Then any writing and any recording, before the photos.
  // html-safe: the grader's own chips; the writing and the recording escape their own text.
  const chips = raw(
    (opts?.chips || '') + MGradeWriting.html(cid, work(cid, st.id, a.id)) + MGradeAudio.html(cid, a, st),
  );
  const status = raw(opts?.status || ''); // html-safe: the grader's own status track
  if (!sent) return String(notInHtml(cid, a, st, status, chips, daysLate));
  const n = sent.pages.length;
  const pages = n ? pagesHtml(cid, st.id, a.id, n) : '';
  const onPaper = sent.how === 'paper' && !n ? html`<div class="m-work-onpaper">Handed in on paper</div>` : '';
  const note = sent.note ? html`<div class="m-work-note">${sent.note}</div>` : '';
  return String(
    html`<div class="m-work" data-sid="${st.id}" data-aid="${a.id}">${chips}${pages}${onPaper}${note}</div>`,
  );
}

/** Unsubmit is on one student's own work (photos, or handed in on paper), not a group's. */
export function canUnsubmit(cid: string, a: ById, st: ById, unit: Unit) {
  const at = shownOn(cid, a, st, unit);
  return !!at && !!at.sent && !at.isTogether;
}

/* ── Nothing in ─────────────────────────────────────────────── */

const isExcused = (cid: string, sid: string, aid: string) => readMark(cellOf(cid, sid, aid)).status === 'excused';

/** A card with nothing in, not Excused (it isn't owed then): Add Work, the status, Grade From Paper. */
export function notInCard(cid: string, a: ById, st: ById, unit: Unit) {
  const at = shownOn(cid, a, st, unit);
  return !!at && !at.sent && !isExcused(cid, st!.id!, a!.id!);
}

function notInHtml(cid: string, a: One, st: One, status: SafeHtml, chips: SafeHtml, daysLate: number) {
  if (isExcused(cid, st.id, a.id)) return '';
  const late = lateText(daysLate);
  return html`<div class="m-work m-work-notin" data-sid="${st.id}" data-aid="${a.id}">${chips}<div class="m-work-notin-head"><h2 class="m-work-notin-title">Nothing Handed In</h2>${late ? html`<span class="m-grade-chip m-grade-chip-late">${late}</span>` : ''}</div><button type="button" class="m-work-add" data-action="m-add-work" data-sid="${st.id}" data-aid="${a.id}">${CAMERA_SVG}Add Work for ${nameFor(cid, st.id)}</button>${status.markup ? html`<div class="m-work-notin-status">${status}</div>` : ''}${paperHtml(cid, a, st)}</div>`;
}

/** How many rows Grade From Paper could set on the piece. 0 on one that isn't marked with levels. */
const paperLevels = (cid: string, a: ById) =>
  a?.id ? (readMarking(toClassId(cid), toAssessmentId(a.id))?.rows.length ?? 0) : 0;

/** Grade From Paper: Set Logan To, on a piece scored by level. Off under Missing, as the levels are. */
function paperHtml(cid: string, a: One, st: One) {
  if (!paperLevels(cid, a)) return '';
  const off = readMark(cellOf(cid, st.id, a.id)).locked ? 'disabled' : '';
  return html`<div class="m-work-paper"><div class="m-work-paper-head">Grade From Paper</div><button type="button" class="m-work-setto" data-action="m-work-setto-menu" aria-haspopup="dialog" data-sid="${st.id}" data-aid="${a.id}" ${off}>Set ${nameFor(cid, st.id)} To${DOWN_SVG}</button></div>`;
}

/* ── The strip pinned at the top ────────────────────────────── */

/** Drawn first in the card, so it can stick to the card's top once the pages have scrolled past. */
export function pinHtml(cid: string, a: One, st: One, unit: Unit) {
  const n = shownOn(cid, a, st, unit)?.sent?.pages.length;
  if (!n) return '';
  const thumbs = Array.from(
    { length: Math.min(n, 3) },
    (_, i) => html`<span class="m-work-pin-thumb">${pageImg('', i, false)}</span>`,
  );
  const name = unit?.view && unit.label ? unit.label : (studentAt(cid, st.id)?.name ?? '');
  return String(
    html`<div class="m-work-pin" aria-hidden="true" data-sid="${st.id}" data-aid="${a.id}"><button type="button" class="m-work-pin-btn" data-action="m-work-top" tabindex="-1" aria-label="Show ${nameFor(cid, st.id)}’s photos">${thumbs}<span class="m-work-pin-name">${name}</span>${UP_SVG}</button></div>`,
  );
}

/* ── One student's To Grade list ────────────────────────────── */

const addWorkAct = html`<span class="m-scard-tograde-act m-scard-add">${CAMERA_SVG}Add Work</span>`;

/** Photos this phone still has for the student, with why they weren't added. Add Work opens with them. */
function keptHtml(cid: string, { studentId, assessmentId }: ReturnType<typeof keptCells>[number]) {
  const cell = { classId: toClassId(cid), studentId, assessmentId };
  const why = keptWords(cell, nameFor(cid, studentId));
  const title = readAssessment(cell.classId, assessmentId)?.title ?? '';
  return html`<button type="button" class="m-scard-tograde-row" data-action="m-add-work" data-sid="${studentId}" data-aid="${assessmentId}" data-then="grade"><span class="m-scard-return-body"><span class="m-scard-return-title">${title}</span><span class="m-scard-return-sub">${why}</span></span>${addWorkAct}</button>`;
}

/** Work waiting is blue with the camera; Missing is amber (the board "Student Card With To Grade"). */
function rowHtml(cid: string, sid: string, { a, kind }: ReturnType<typeof studentList>[number]) {
  const isGrade = kind === 'grade';
  const line = isGrade
    ? html`<span class="m-scard-return-sub m-scard-sent">${CAMERA_SVG}${sentLine({ enrollment_id: sid, assessment_id: a.id }, null, cid)}</span>`
    : html`<span class="m-scard-return-sub${isMissing(cid, sid, a.id) ? ' m-scard-missing' : ''}">${notInLine(cid, a, sid)}</span>`;
  const opens = raw(isGrade ? 'data-only="student"' : 'data-then="grade"');
  return html`<button type="button" class="m-scard-tograde-row" data-action="${isGrade ? 'm-assess-grade' : 'm-add-work'}" data-sid="${sid}" data-aid="${a.id}" ${opens}><span class="m-scard-return-body"><span class="m-scard-return-title">${a.title}</span>${line}</span>${isGrade ? html`<span class="m-scard-tograde-act">Grade</span>` : addWorkAct}</button>`;
}

/** The work waiting, with Grade, then photos that weren't added and the pieces not in, with Add Work: on the student card and View Profile. '' when
    there is nothing, or the class takes no work. */
export function studentListHtml(cid: string, st: ById) {
  const sid = st?.id;
  if (!sid) return '';
  const kept = keptCells(toClassId(cid), toStudentId(sid));
  const isKept = (aid: string) => kept.some(({ assessmentId }) => assessmentId === aid);
  const rows = studentList(cid, sid).filter(({ a, kind }) => kind === 'grade' || !isKept(a.id));
  if (!rows.length && !kept.length) return '';
  const [grade, missing] = [rows.filter(({ kind }) => kind === 'grade'), rows.filter(({ kind }) => kind !== 'grade')];
  const own = (some: typeof rows) => some.map(row => rowHtml(cid, sid, row));
  return String(
    html`<div class="m-scard-tograde"><div class="m-scard-return-head">To Grade</div>${own(grade)}${kept.map(cell => keptHtml(cid, cell))}${own(missing)}</div>`,
  );
}

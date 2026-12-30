// @ts-check
/* add-work.ts — Add Work on the phone (S7-F3).

   The teacher photographs a student's paper work and it is filed as that
   student's work for the piece, the way a student's own send is. Two ways in:
   - from a not-in card in the grader: Save and Next walks the students with
     nothing in (Add Work, Then the Next Student Not In), Done ends it;
   - from a student's To Grade list (card or View Profile): one student, then
     Save and Grade opens the grader on that work (Add Work, Then Grade It).
   When the student already has work in, the teacher chooses Add as More
   Pages, Replace Them or Skip (Adding Work for a Student Who Already Sent
   Some).

   Photos the server turned down after the screen had gone on come back with
   the student they were for (add-work-kept.ts).

   Every photo is made smaller as a student's is (data-api/workPages.ts),
   and kept on the phone until it has gone up (data-api/sendWork.ts).
   Replace Them deletes only the work this screen showed: with anything newer
   in, it asks again. In Demo Mode nothing is ever sent. Add Work opens only
   where the class takes work (the student page and Send Work).

   The screen is one overlay over the app; it is not on the nav stack. What
   it looks like and says is teacher-mobile/add-work-view.ts. */
import { MOST_PAGES, readWorkIn, type WorkIn } from '../data-api/addWork.ts';
import { readAssessment } from '../data-api/assessments.ts';
import {
  type AssessmentId,
  type ClassId,
  type PageId,
  type StudentId,
  toAssessmentId,
  toClassId,
  toStudentId,
} from '../data-api/ids.ts';
import type { Cell } from '../data-api/marks.ts';
import { type HowAdded, sendPages, type Sent } from '../data-api/sendWork.ts';
import { readStudents, type Student } from '../data-api/students.ts';
import { readNotIn, takesWork } from '../data-api/waiting.ts';
import { pagesFrom, type WorkPage } from '../data-api/workPages.ts';
import { holdPictures, readPagesIn } from '../data-api/workPictures.ts';
import { html, setHtml } from '../shared/html.ts';
import { hasKept, keptAreIn, keptWords, openKept } from './add-work-kept.ts';
import { cameraHtml, conflictHtml, FILE_REFUSED, saveRefused, shutterHtml, topHtml } from './add-work-view.ts';

/** What the student has in, as the screen shows it. */
interface Conflict {
  work: WorkIn;
  when: string;
  pages: readonly PageId[];
}

interface AddWorkState {
  cid: ClassId;
  aid: AssessmentId;
  then: 'grade' | 'next';
  pile: StudentId[];
  idx: number;
  pages: WorkPage[];
  thumbs: string[];
  /** Those of `pages` that this phone still had: the uploads they were in. */
  kept: readonly string[];
  msg: string;
  busy: boolean;
  conflict: Conflict | null;
}

/** What a save came to: 'sent' once the pages are kept here to go up, or are up. */
export interface AddWorkSaved {
  result: 'sent' | NonNullable<Sent['why']>;
}

interface AddWorkConfig {
  /** A test's own, in place of the app's. */
  prepare?: Parameters<typeof pagesFrom>[1];
  /** Opens the grader on that work. */
  onGrade?: ((cid: string, aid: string, sid: string) => void) | null;
}

/** The open screen's state; null while it is closed. */
let _s = null as AddWorkState | null;
let _seq = 0; // goes up whenever the screen closes or moves to another student
let _prepare: AddWorkConfig['prepare'];
let _onGrade: AddWorkConfig['onGrade'];
const _pics = holdPictures(); // the conflict sheet's pictures of the pages already in

function configure(opts: AddWorkConfig) {
  if ('prepare' in opts) _prepare = opts.prepare;
  if ('onGrade' in opts) _onGrade = opts.onGrade;
}

/* ── Who and what ───────────────────────────────────────────── */

const studentOf = (cid: ClassId, sid: StudentId): Student | null =>
  readStudents(cid, 'lastName').find(({ id }) => id === sid) ?? null;

// "Olivia M."
function shortOf(st: Student | null): string {
  const last = st ? st.lastName.trim() : '';
  return st ? st.shortName + (last ? ` ${last.charAt(0)}.` : '') : '';
}

const sidOf = (s: AddWorkState): StudentId => s.pile[s.idx];
const cellNow = (s: AddWorkState): Cell => ({ classId: s.cid, studentId: sidOf(s), assessmentId: s.aid });

// The next student in the pile who still has nothing in, or -1.
const nextIdx = (s: AddWorkState): number => s.pile.findIndex((sid, i) => i > s.idx && !readWorkIn(s.cid, sid, s.aid));

/* ── Opening and closing ────────────────────────────────────── */

/* then 'grade': one student, Save and Grade. Otherwise the students with
   nothing in, from `sid` on, Save and Next. */
function open(cid: string, aid: string, sid: string, opts?: { then?: string }): boolean {
  if (!cid || !aid || !sid) return false;
  const [classId, id, student] = [toClassId(cid), toAssessmentId(aid), toStudentId(sid)];
  const isTaken = takesWork(classId, id) || hasKept({ classId, studentId: student, assessmentId: id });
  if (!isTaken || !studentOf(classId, student)) return false;
  close();
  const then = opts && opts.then === 'grade' ? 'grade' : 'next';
  const pile = then === 'next' ? [...readNotIn(classId, id)] : [student];
  if (!pile.includes(student)) pile.unshift(student);
  _s = {
    cid: classId,
    aid: id,
    then,
    pile,
    idx: pile.indexOf(student),
    pages: [],
    thumbs: [],
    kept: [],
    msg: '',
    busy: false,
    conflict: null,
  };
  const root = document.createElement('div');
  root.id = 'm-addwork';
  root.className = 'm-addwork';
  root.setAttribute('role', 'dialog');
  root.setAttribute('aria-modal', 'true');
  root.setAttribute('aria-labelledby', 'm-addwork-title');
  document.body.appendChild(root);
  root.addEventListener('click', onClick);
  root.addEventListener('change', onChange);
  document.addEventListener('keydown', onKey);
  draw();
  root.querySelector<HTMLElement>('.m-addwork-shutter')?.focus();
  bringBack().catch(reportError);
  return true;
}

function forgetPages(s: AddWorkState) {
  s.thumbs.forEach(url => URL.revokeObjectURL(url));
  s.thumbs = [];
  s.pages = [];
  s.kept = [];
}

function close() {
  _seq++;
  if (!_s) return;
  forgetPages(_s);
  _pics.letGo();
  document.getElementById('m-addwork')?.remove();
  document.removeEventListener('keydown', onKey);
  _s = null as AddWorkState | null;
}

/* ── Drawing ────────────────────────────────────────────────── */

function saveWords(s: AddWorkState): string {
  if (s.then === 'grade') return 'Save and Grade';
  const next = nextIdx(s);
  return next < 0 ? 'Save' : `Save and Next: ${shortOf(studentOf(s.cid, s.pile[next]))}`;
}

function bodyHtml(s: AddWorkState, st: Student) {
  const { busy, msg, conflict } = s;
  if (conflict) {
    const { work, when, pages } = conflict;
    const kept = s.kept.length ? s.thumbs : [];
    return conflictHtml({
      first: st.shortName,
      isOnPaper: work.isOnPaper,
      photos: pages.length,
      when,
      kept,
      busy,
      msg,
    });
  }
  return cameraHtml({
    pile: s.then === 'next' ? s.pile.map(sid => shortOf(studentOf(s.cid, sid))) : [],
    at: s.idx,
    thumbs: s.thumbs,
    isFull: s.pages.length >= MOST_PAGES,
    busy,
    msg,
    save: saveWords(s),
  });
}

function draw() {
  const root = document.getElementById('m-addwork');
  if (!root || !_s) return;
  const s = _s;
  const piece = readAssessment(s.cid, s.aid);
  const st = studentOf(s.cid, sidOf(s));
  if (!piece || !st) return close();
  const count = s.then === 'next' && !s.conflict ? `${s.idx + 1} of ${s.pile.length}` : '';
  const top = topHtml({ title: piece.title, name: st.name, isThenGrade: s.then === 'grade', count });
  setHtml(root, html`${top}${bodyHtml(s, st)}`);
  const cell = cellNow(s);
  _pics.show(root, s.cid, img => {
    const pageId = s.conflict?.pages[Number(img.getAttribute('data-aw-page'))];
    return pageId ? { cell, pageId } : null;
  });
  _pics.sweep();
}

/* ── Taking photos ──────────────────────────────────────────── */

function onChange(e: Event) {
  const input = e.target as HTMLInputElement;
  if (!_s || !input || !input.classList || !input.classList.contains('m-addwork-input')) return;
  const files = [...(input.files || [])];
  input.value = '';
  if (!files.length || _s.busy) return;
  addFiles(files);
}

/** Puts a file's pages after those taken. Answers what to say of it. */
function keep(s: AddWorkState, pages: readonly WorkPage[]): string {
  for (const page of pages) {
    if (s.pages.length >= MOST_PAGES) return 'A piece of work can have 30 pages at most.';
    s.pages.push(page);
    s.thumbs.push(URL.createObjectURL(page.thumb));
  }
  return '';
}

/* Shrink each file and keep its pages, in order. */
async function addFiles(files: File[]): Promise<void> {
  if (!_s) return;
  const [seq, state] = [_seq, _s];
  state.busy = true;
  state.msg = '';
  draw();
  let said = '';
  for (const file of files) {
    const { pages, why } = await pagesFrom(file, _prepare);
    if (seq !== _seq) return;
    said = (why ? FILE_REFUSED[why] : keep(state, pages)) || said;
  }
  state.busy = false;
  state.msg = said;
  draw();
}

/* ── Saving ─────────────────────────────────────────────────── */

// After work is filed: the grader, the Grade tab's count and the lists follow.
export function filed(cid: string, aid: string) {
  if (window.MGrade && MGrade.refreshSwiper) MGrade.refreshSwiper(cid, aid);
  if (window.MGradePhotos) MGradePhotos.syncTabBadge(cid);
}

function advance(s: AddWorkState) {
  forgetPages(s);
  s.conflict = null;
  s.msg = '';
  if (s.then === 'grade') {
    close();
    if (_onGrade) _onGrade(s.cid, s.aid, sidOf(s));
    return;
  }
  const next = nextIdx(s);
  if (next < 0) return close();
  _seq++;
  s.idx = next;
  draw();
  bringBack().catch(reportError);
}

// What the student has in now, to ask about.
function conflictOf(cell: Cell): Conflict | null {
  const work = readWorkIn(cell.classId, cell.studentId, cell.assessmentId);
  return work && { work, ...readPagesIn(cell) };
}

/* The photos this phone still has for the student: in the camera, or over
   the choice where work is in by now, with why they weren't added. */
async function bringBack(): Promise<void> {
  if (!_s || !hasKept(cellNow(_s))) return;
  const [state, seq, cell] = [_s, _seq, cellNow(_s)];
  state.busy = true;
  draw();
  const { uploads, pages } = await openKept(cell);
  if (seq !== _seq) return;
  state.busy = false;
  if (pages.length) {
    keep(state, pages);
    state.kept = uploads;
    state.msg = keptWords(cell, studentOf(cell.classId, cell.studentId)?.shortName ?? '');
    state.conflict = conflictOf(cell);
  }
  draw();
}

/* mode: 'new' (Save), 'add' or 'replace' (the already-sent choice). */
async function save(mode: HowAdded): Promise<AddWorkSaved | void> {
  if (!_s || _s.busy || !_s.pages.length) return;
  const [state, seq] = [_s, _seq];
  const cell = cellNow(state);
  const first = studentOf(cell.classId, cell.studentId)?.shortName ?? '';
  state.busy = true;
  state.msg = '';
  draw();
  const sent = await sendPages(cell, state.pages, mode, state.conflict?.work.seen ?? '', state.kept);
  const result = sent.why ?? 'sent';
  if (result === 'sent') {
    await keptAreIn(state.kept);
    filed(state.cid, state.aid);
  }
  if (seq !== _seq || _s !== state) return { result };
  // Turned down again: the phone has them under this upload now.
  if (sent.why && sent.upload) state.kept = [sent.upload];
  state.busy = false;
  if (result === 'sent') {
    advance(state);
  } else if (result === 'already_sent' || result === 'on_paper') {
    state.conflict = conflictOf(cell);
    draw();
  } else if (result === 'nothing_sent') {
    // The work was taken away meanwhile: file these as new.
    state.conflict = null;
    return save('new');
  } else {
    state.msg = saveRefused(result, sent.room, first);
    draw();
  }
  return { result };
}

function skip() {
  if (_s && !_s.busy) advance(_s);
}

// Done with photos taken and not saved: they are saved first.
async function done(): Promise<void> {
  if (!_s || _s.busy) return;
  if (_s.then === 'grade' || !_s.pages.length || _s.conflict) return close();
  const state = _s;
  const saved = await save('new');
  if (_s === state && saved?.result === 'sent') close();
}

/* ── Events ─────────────────────────────────────────────────── */

function onClick(e: MouseEvent) {
  const btn = (e.target as Element).closest('[data-aw]') as HTMLButtonElement | null;
  if (!btn || btn.disabled) return;
  const what = btn.getAttribute('data-aw');
  if (what === 'close') done();
  else if (what === 'save') save('new');
  else if (what === 'add' || what === 'replace') save(what);
  else if (what === 'skip') skip();
}

function onKey(e: KeyboardEvent) {
  if (!_s) return;
  if (e.key === 'Escape') {
    e.preventDefault();
    close();
    return;
  }
  // The shutter is a label: Enter and Space open the camera from the keyboard.
  const t = e.target as HTMLElement | null;
  if ((e.key === 'Enter' || e.key === ' ') && t && t.classList && t.classList.contains('m-addwork-shutter')) {
    e.preventDefault();
    const input = t.querySelector('input');
    if (input && !input.disabled) input.click();
  }
}

export const MAddWork = {
  configure,
  open,
  close,
  isOpen: () => !!_s,
  addFiles,
  save,
  skip,
  done,
  shutterHtml,
  _state: () => _s,
};

window.MAddWork = MAddWork; // bridge until the classic files that read it import it

// @ts-check
/* split-scan.ts — Split a Scan on the phone (Add Work for the Class, B7).

   The photocopier emails one PDF of the whole pile. On the phone the teacher
   saves it from Mail to the phone, then chooses it here (Choose a File,
   opened from the Grade tab's row menu). This screen does what the
   desktop's Split the Scan and Add Work for the Class do, sized for a
   phone: the class and the assessment, Pages per Student, each piece with
   the top of its first page and a name box, blank pages left out and shown
   dimmed, Turn on a page, then Check the N Pieces and Add Work for N
   Students (docs/plans/add-work-for-class-plan.md, B2 and B7).

   This file holds what is on the screen and what a tap does. Beside it:
   split-scan-model.ts (no DOM), split-scan-view.ts and split-scan-check.ts
   (what it looks like, and Add Work's writes), split-scan-names.ts (the
   name boxes), split-scan-pictures.ts (the pages' pictures, and Turn).

   The plan's rules, here:
   - Nothing is saved until Add Work. The scan and its pages are held in
     this page's memory only, and let go when the screen closes.
   - File names never leave the phone: every page is renamed page-N.jpg as
     it is read and again when staged (AddWorkStage) and sent
     (data-api/sendWork.ts). The scan's own name is shown nowhere.
   - The whole scan is never uploaded: only each student's own pages, one
     student, one write.
   - Replace Them deletes only what the check step showed.
   - Add Work is not possible while pages are being read or turned.
   Upload trouble after a write is answered shows only on the sync dot.

   MSplitScan.configure({ onClass, onClose })
     onClass(cid)   the class was switched here (the shell redraws).
     onClose()      the screen closed.
   MSplitScan.open(cid, aid)        → true when it opened.
   MSplitScan.choose(file)          a file chosen on the screen.
   MSplitScan.close() / isOpen() */
import { readAssessment } from '../data-api/assessments.ts';
import { type ClassId, toAssessmentId, toClassId } from '../data-api/ids.ts';
import { openClass } from '../data-api/open.ts';
import { readScan } from '../data-api/workPages.ts';
import { html, setHtml } from '../shared/html.ts';
import { AddWorkSplitModel } from '../shared/add-work-split-model.ts';
import { filed } from './add-work.ts';
import { addAll, checkHtml, waitingRows } from './split-scan-check.ts';
import { MSplitScanModel, type ScanState } from './split-scan-model.ts';
import { focusNextUnnamed, nameInput, onNameKey, onNameLeft, onNameTyped } from './split-scan-names.ts';
import { letGoPictures, makeCrops, turn } from './split-scan-pictures.ts';
import { askHtml, pickHtml, readingHtml, readingWords, readSoFar, splitHtml, topHtml } from './split-scan-view.ts';

const GLIDE_MS = 200;
const UNUSABLE = "That file couldn't be used. Try another photo.";

interface Hooks {
  onClass: ((cid: string) => void) | null;
  onClose: (() => void) | null;
}
const _cfg: Hooks = { onClass: null, onClose: null };
let _s = null as ScanState | null; // the open screen's state

const configure = (opts: Partial<Hooks>) => void Object.assign(_cfg, opts);

/* ── Opening ────────────────────────────────────────────────── */

const newState = (cid: ClassId, aid: string, root: HTMLElement): ScanState => ({
  cid,
  aid: aid ? toAssessmentId(aid) : '',
  phase: 'pick',
  file: null,
  said: '',
  read: 0,
  total: 0,
  step: 'read',
  m: null as unknown as AwsModel,
  list: [],
  byId: {},
  thumbs: {},
  crops: {},
  turning: {},
  choices: {},
  stage: null,
  had: {},
  firsts: {},
  run: null,
  added: 0,
  note: '',
  asking: false,
  root,
  open: new AbortController(),
});

function open(cid: string, aid: string): boolean {
  close(true);
  const root = document.createElement('div');
  root.id = 'm-splitscan';
  root.className = 'm-ss';
  root.setAttribute('role', 'dialog');
  root.setAttribute('aria-modal', 'true');
  root.setAttribute('aria-labelledby', 'm-ss-title');
  document.body.appendChild(root);
  const s = (_s = newState(toClassId(cid), aid, root));
  pickAssessment(s);
  const { signal } = s.open;
  root.addEventListener('click', e => onClick(s, e), { signal });
  root.addEventListener('pointerdown', onPointerDown, { signal });
  root.addEventListener('change', onChange, { signal });
  root.addEventListener('input', e => onNameTyped(s, e), { signal });
  root.addEventListener('keydown', e => onNameKey(s, e, (at, sid) => putName(s, at, sid)), { signal });
  root.addEventListener('focusout', e => onNameLeft(s, e), { signal });
  document.addEventListener('keydown', e => onKey(s, e), { signal });
  window.addEventListener('beforeunload', e => beforeUnload(s, e), { signal });
  draw(s);
  root.querySelector<HTMLElement>('.m-ss-cancel')?.focus();
  return true;
}

// The assessment asked for, when it is offered; else the one with the most Not In.
function pickAssessment(s: ScanState) {
  const offered = MSplitScanModel.assessments(s.cid);
  if (!offered.some(({ a }) => a.id === s.aid)) s.aid = offered.length ? offered[0].a.id : '';
}

function close(quiet?: boolean) {
  const s = _s;
  if (!s) return;
  _s = null as ScanState | null;
  s.open.abort();
  letGoPictures(s);
  s.m = null as unknown as AwsModel;
  s.file = null;
  s.stage = null;
  s.root.remove();
  // Closed while another class was on its way: the phone stays on this one.
  if (s.switching) openClass(s.cid).catch(reportError);
  if (!quiet && _cfg.onClose) _cfg.onClose();
}

/* ── Reading the scan ───────────────────────────────────────── */

const isPdf = ({ type, name }: File): boolean =>
  ['application/pdf', 'application/x-pdf'].includes(type.toLowerCase()) || /\.pdf$/i.test(name);

function choose(file: File): boolean {
  const s = _s;
  // While another class loads, the class on screen is not the one asked for.
  if (!s || s.phase !== 'pick' || !file || s.switching) return false;
  if (!isPdf(file)) {
    s.said = 'Only a PDF can be split. Choose the scan’s PDF.';
    draw(s);
    return false;
  }
  if (!s.aid || !readAssessment(s.cid, s.aid)) return false;
  s.said = '';
  s.list = MSplitScanModel.students(s.cid, s.aid);
  s.byId = Object.fromEntries(s.list.map(st => [st.id, st]));
  Object.assign(s, { file, phase: 'reading', read: 0, total: 0, step: 'read' });
  draw(s);
  read(s, file);
  return true;
}

function showRead(s: ScanState) {
  const line = s.root.querySelector('.m-ss-wait-line');
  if (line) line.textContent = readingWords(s);
  const fill = s.root.querySelector<HTMLElement>('.m-ss-fill');
  if (fill) fill.style.transform = `scaleX(${readSoFar(s)})`;
}

async function read(s: ScanState, file: File): Promise<void> {
  const tell: Parameters<typeof readScan>[2] = (step, page, pages) => {
    if (s.open.signal.aborted) return;
    Object.assign(s, { step, total: pages }, step === 'read' ? { read: page } : {});
    showRead(s);
  };
  const res = await readScan(file, s.open.signal, tell).catch(() => ({ pages: [], refusal: UNUSABLE }));
  if (s.open.signal.aborted || !res) return;
  // The scan itself is let go: only its pages are kept, in memory.
  s.file = null;
  if (res.refusal) {
    s.phase = 'pick';
    s.said = res.refusal;
    return draw(s);
  }
  const pages = res.pages.map(({ page, isBlank }, i) => ({
    page: { ...page, name: `page-${i + 1}.jpg` },
    blank: isBlank,
  }));
  s.m = AddWorkSplitModel.model(pages, s.list);
  s.m.setPer(AddWorkSplitModel.startPer(s.m.counts().kept, s.list.length));
  s.phase = 'split';
  draw(s);
  makeCrops(s);
  nameInput(s, 0)?.focus({ preventScroll: true });
}

/* ── Drawing ────────────────────────────────────────────────── */

const BODY = { pick: pickHtml, reading: readingHtml, split: splitHtml, check: checkHtml, done: checkHtml };

function draw(s: ScanState) {
  if (_s !== s) return;
  const keep = s.root.querySelector('.m-ss-body')?.scrollTop ?? 0;
  setHtml(s.root, html`${topHtml(s)}${BODY[s.phase](s)}${s.asking ? askHtml(s) : ''}`);
  const again = s.root.querySelector('.m-ss-body');
  if (again && s.drawnPhase === s.phase) again.scrollTop = keep;
  s.drawnPhase = s.phase;
}

// The pieces' cards glide to their new places when pages move between them.
function glide(s: ScanState, change: () => void) {
  const before = new Map<string | null, DOMRect>();
  s.root
    .querySelectorAll('.m-ss-tile[data-no]')
    .forEach(el => before.set(el.getAttribute('data-no'), el.getBoundingClientRect()));
  change();
  draw(s);
  // Reduce Motion: a card that moved fades up where it is.
  const calm = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  s.root.querySelectorAll('.m-ss-tile').forEach(el => {
    const was = before.get(el.getAttribute('data-no'));
    if (!was || !el.animate) return;
    const now = el.getBoundingClientRect();
    const [dx, dy] = [was.left - now.left, was.top - now.top];
    if (!dx && !dy) return;
    if (calm) return void (window.MotionSafety && window.MotionSafety.fade(el));
    el.animate([{ transform: `translate(${dx}px,${dy}px)` }, { transform: 'none' }], {
      duration: GLIDE_MS,
      easing: 'ease-out',
    });
  });
}

/* ── Steps ──────────────────────────────────────────────────── */

function putName(s: ScanState, at: number, sid: string) {
  s.m.name(at, sid);
  s.note = '';
  draw(s);
  focusNextUnnamed(s, at);
}

function toCheck(s: ScanState) {
  if (!s.m.canMatch() || Object.keys(s.turning).length) return;
  const { stage, had, firsts, refused } = MSplitScanModel.stageFor(s.cid, s.aid, s.m, s.list, s.choices);
  Object.assign(s, { stage, had, firsts, run: null, added: 0, phase: 'check' });
  s.note = refused.length ? 'A piece of work can have 30 pages at most. Some pieces were not checked.' : '';
  draw(s);
  s.root.querySelector<HTMLElement>('.m-ss-primary')?.focus({ preventScroll: true });
}

function toSplit(s: ScanState) {
  if (!s.m || (s.run && s.run.busy)) return;
  Object.assign(s, { stage: null, run: null, note: '' });
  s.phase = s.m.counts().pieces ? 'split' : 'done';
  draw(s);
  if (s.phase === 'split') focusNextUnnamed(s, -1);
}

// Add Work for N Students.
async function add(s: ScanState): Promise<void> {
  const { stage } = s;
  if (s.phase !== 'check' || !stage || (s.run && s.run.busy) || !stage.counts().ready) return;
  const run = (s.run = { busy: true, line: 'Adding…', said: '', stopped: null });
  draw(s);
  const { out, sent } = await addAll(s, stage, (done, total) => {
    run.line = `Adding ${done} of ${total}…`;
    const line = s.root.querySelector('.m-ss-foot .m-ss-wait-line');
    if (line) line.textContent = run.line;
  });
  if (Object.keys(sent).length) filed(s.cid, s.aid);
  if (_s !== s || !s.m) return;
  s.added += out.added;
  s.run = { busy: false, said: out.said || '', stopped: out.stopped };
  // The added students' pieces leave the scan; their pictures are let go.
  letGoPictures(s, MSplitScanModel.settle(s.m, sent));
  // A student no longer in the class: their piece has no name again.
  s.m.pieces().forEach(p => p.sid && !stage.row(p.sid) && s.m.name(p.at, ''));
  if (!waitingRows(stage).length && !out.stopped) s.phase = 'done';
  draw(s);
}

function cancel(s: ScanState) {
  if (s.run && s.run.busy) return;
  const waiting = (s.phase === 'reading' && s.read) || (s.m && s.m.counts().pieces);
  if (!waiting || s.asking) return close();
  s.asking = true;
  draw(s);
  s.root.querySelector<HTMLElement>('[data-ss="stay"]')?.focus();
}

function stay(s: ScanState) {
  s.asking = false;
  draw(s);
}

async function switchClass(s: ScanState, cid: ClassId): Promise<void> {
  if (cid === s.cid || s.switching) return;
  s.switching = true;
  draw(s);
  const isOpen = await openClass(cid).catch(() => null);
  // The class that didn't come counts as the open one: this screen, and the phone, stay on the one before.
  if (_s === s && isOpen === null) await openClass(s.cid).catch(reportError);
  if (_s !== s) return;
  s.switching = false;
  if (isOpen === null) s.said = "That class couldn't be opened. Try again.";
  if (isOpen) {
    Object.assign(s, { cid, aid: '', choices: {} });
    pickAssessment(s);
    if (_cfg.onClass) _cfg.onClass(cid);
  }
  draw(s);
}

/* ── Events ─────────────────────────────────────────────────── */

const of = (btn: Element, name: string): string => btn.getAttribute('data-' + name) || '';

function onPickTap(s: ScanState, what: string, btn: Element) {
  // A class still loading: nothing on the pick screen answers until it is in.
  if (s.switching) return;
  if (what === 'class') switchClass(s, toClassId(of(btn, 'cid')));
  if (what !== 'piece') return;
  s.aid = toAssessmentId(of(btn, 'aid'));
  draw(s);
}

function onSplitTap(s: ScanState, what: string, btn: Element) {
  const [at, no] = [Number(of(btn, 'at')), Number(of(btn, 'no'))];
  const moves: Record<string, () => void> = {
    per: () => s.m.setPer(s.m.per() + Number(of(btn, 'd'))),
    leaveOut: () => s.m.setLeaveOut(!s.m.leaveOut()),
    fewer: () => s.m.fewer(at),
    more: () => s.m.more(at),
    keep: () => s.m.keep(no, true),
    leaveOne: () => s.m.keep(no, false),
  };
  if (Object.hasOwn(moves, what)) glide(s, moves[what]);
  else if (what === 'turn') turn(s, no, () => draw(s));
  else if (what === 'fit') putName(s, at, of(btn, 'sid'));
  else if (what === 'check') toCheck(s);
}

function onCheckTap(s: ScanState, what: string, btn: Element) {
  if (what === 'toSplit') toSplit(s);
  else if (what === 'add') add(s);
  else if (what === 'choice' && s.phase === 'check' && s.stage) {
    const [sid, choice] = [of(btn, 'sid'), of(btn, 'choice')];
    if (s.stage.choose(sid, choice)) s.choices[sid] = choice;
    draw(s);
  }
}

function onClick(s: ScanState, e: MouseEvent) {
  const btn = (e.target as Element).closest('[data-ss]') as HTMLButtonElement | null;
  if (_s !== s || !btn || btn.disabled || btn.getAttribute('aria-disabled') === 'true') return;
  const what = of(btn, 'ss');
  if (s.asking) {
    if (what === 'leave') close();
    if (what === 'stay') stay(s);
    return;
  }
  if (what === 'cancel') cancel(s);
  else if (s.phase === 'pick') onPickTap(s, what, btn);
  else if (s.phase === 'split') onSplitTap(s, what, btn);
  else onCheckTap(s, what, btn);
}

// A student button under a name box keeps the box's focus, so the tap lands.
function onPointerDown(e: PointerEvent) {
  if ((e.target as Element).closest('.m-ss-fit')) e.preventDefault();
}

function onChange(e: Event) {
  const input = e.target as HTMLInputElement;
  if (!_s || !input.classList.contains('m-ss-input')) return;
  const file = (input.files || [])[0];
  input.value = '';
  if (file) choose(file);
}

function onKey(s: ScanState, e: KeyboardEvent) {
  if (e.key !== 'Escape') return;
  e.preventDefault();
  if (s.asking) stay(s);
  else cancel(s);
}

function beforeUnload(s: ScanState, e: BeforeUnloadEvent) {
  if (!(s.m || (s.phase === 'reading' && s.read))) return;
  e.preventDefault();
  e.returnValue = '';
}

export const MSplitScan = {
  configure,
  // Whether the class has an assessment to split a scan into.
  offeredIn: (cid: string) => MSplitScanModel.assessments(cid).length > 0,
  open,
  choose,
  close: () => close(),
  isOpen: () => !!_s,
  _state: () => _s,
};

window.MSplitScan = MSplitScan; // bridge until the classic files that read it import it

// @ts-check
/* split-scan-view.ts — what Split a Scan looks like while the scan is chosen, read and split. The check step is
   split-scan-check.ts, and teacher-mobile/split-scan.ts holds what is on the screen. */
import { readWorkIn } from '../data-api/addWork.ts';
import { dayOf } from '../data-api/addWorkParts.ts';
import { readPicker } from '../data-api/classes.ts';
import { toAssessmentId, toStudentId } from '../data-api/ids.ts';
import { html, raw, type SafeHtml } from '../shared/html.ts';
import { AddWorkSplitModel } from '../teacher/add-work-split-model.ts';
import { counted, MSplitScanModel, type ScanOffered, type ScanState } from './split-scan-model.ts';
import { thumbOf } from './split-scan-pictures.ts';

const TURN_ICON = raw(
  '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12a9 9 0 1 1-3-6.7"></path><path d="M21 4v5h-5"></path></svg>',
);

type Markup = SafeHtml | '';
const off = (isOff: boolean) => (isOff ? 'disabled' : '');

export function topHtml(s: ScanState): SafeHtml {
  const back =
    s.phase === 'check' && !s.run
      ? html`<button type="button" class="m-ss-cancel" data-ss="toSplit">Back</button>`
      : html`<button type="button" class="m-ss-cancel" data-ss="cancel">${s.phase === 'done' ? 'Done' : 'Cancel'}</button>`;
  const title = s.phase === 'check' || s.phase === 'done' ? 'Add Work' : 'Split the Scan';
  return html`<div class="m-ss-top">${back}<h1 class="m-ss-title" id="m-ss-title">${title}</h1><span class="m-ss-top-end" aria-hidden="true"></span></div>`;
}

/* ── Choosing ───────────────────────────────────────────────── */

const classHtml = (c: ReturnType<typeof readPicker>[number], isOn: boolean) =>
  html`<button type="button" class="m-ss-option${isOn ? ' is-on' : ''}" data-ss="class" data-cid="${c.id}" aria-pressed="${String(isOn)}"><span class="m-ss-option-name">${c.name}</span></button>`;

function pieceHtml({ a, notIn }: ScanOffered, isOn: boolean) {
  const day = a.assigned && dayOf(a.assigned);
  const sub = [`${notIn} Not In`, day ? `Due ${day}` : ''].filter(Boolean).join(' · ');
  return html`<button type="button" class="m-ss-option${isOn ? ' is-on' : ''}" data-ss="piece" data-aid="${a.id}" aria-pressed="${String(isOn)}"><span class="m-ss-option-name">${a.title || 'Untitled'}</span><span class="m-ss-option-sub">${sub}</span></button>`;
}

export function pickHtml(s: ScanState): SafeHtml {
  const classes = readPicker(s.cid);
  const offered = MSplitScanModel.assessments(s.cid);
  const said = s.said ? html`<p class="m-ss-said" role="alert">${s.said}</p>` : '';
  const pickClass =
    classes.length > 1
      ? html`<h2 class="m-ss-h" id="m-ss-class-h">Class</h2><div class="m-ss-options" role="group" aria-labelledby="m-ss-class-h">${classes.map(c => classHtml(c, c.id === s.cid))}</div>`
      : '';
  const pickPiece = offered.length
    ? html`<div class="m-ss-options" role="group" aria-labelledby="m-ss-piece-h">${offered.map(r => pieceHtml(r, r.a.id === s.aid))}</div>`
    : html`<p class="m-ss-hint">No assessment in this class takes work yet.</p>`;
  const can = !!s.aid && offered.length > 0 && !s.switching;
  return html`<div class="m-ss-body">${said}${pickClass}<h2 class="m-ss-h" id="m-ss-piece-h">Assessment</h2>${pickPiece}<p class="m-ss-privacy">The scan is split on this phone. Only each student’s own pages upload.</p></div><div class="m-ss-foot"><label class="m-ss-primary m-ss-choose${can ? '' : ' is-off'}">Choose a File<input type="file" class="m-ss-input" accept="application/pdf,.pdf" ${off(!can)}></label></div>`;
}

/* ── Reading ────────────────────────────────────────────────── */

export function readingWords(s: ScanState): string {
  if (s.step === 'blank') return 'Looking for Blank Pages…';
  return s.read ? `Reading Page ${s.read} of ${s.total}…` : 'Opening the Scan…';
}

/** How much of the scan is read, 0 to 1. */
export const readSoFar = (s: ScanState): number => (s.total ? (s.step === 'blank' ? 1 : s.read / s.total) : 0);

export const readingHtml = (s: ScanState): SafeHtml =>
  html`<div class="m-ss-body m-ss-wait"><p class="m-ss-wait-line" role="status">${readingWords(s)}</p><div class="m-ss-track" aria-hidden="true"><span class="m-ss-fill" style="transform:scaleX(${readSoFar(s)})"></span></div><p class="m-ss-hint">The scan is read on this phone and is not uploaded whole.</p></div>`;

/* ── Splitting ──────────────────────────────────────────────── */

function blankWords(s: ScanState): string {
  const { blank, left } = s.m.counts();
  if (!blank) return '';
  if (!s.m.leaveOut()) return `${counted(blank, 'page looks', 'pages look')} blank, all kept`;
  const kept = blank > left ? `, ${blank - left} kept` : '';
  return `${counted(left, 'blank page', 'blank pages')} left out${kept}`;
}

function setHtml(s: ScanState): SafeHtml {
  const [per, on, blank] = [s.m.per(), String(s.m.leaveOut()), blankWords(s)];
  const step = (d: string, name: string, sign: string, isOff: boolean) =>
    html`<button type="button" class="m-ss-step" data-ss="per" data-d="${d}" aria-label="${name}" ${off(isOff)}>${sign}</button>`;
  const fewer = step('-1', 'One fewer page per student', '−', per <= 1);
  const more = step('1', 'One more page per student', '+', per >= AddWorkSplitModel.maxPiece());
  return html`<div class="m-ss-set"><span class="m-ss-set-label" id="m-ss-per-h">Pages per Student</span><div class="m-ss-stepper" role="group" aria-labelledby="m-ss-per-h">${fewer}<span class="m-ss-per">${per}</span>${more}</div></div><button type="button" class="m-ss-switch" role="switch" data-ss="leaveOut" aria-checked="${on}"><span class="m-ss-switch-label">Leave Out Blank Pages</span><span class="m-ss-switch-track" aria-hidden="true"><span class="m-ss-switch-knob"></span></span></button>${blank ? html`<p class="m-ss-tally">${blank}</p>` : ''}`;
}

function tallyHtml(s: ScanState): SafeHtml {
  const { named, unnamed, twice } = s.m.counts();
  const more = twice ? html` · <b class="is-bad">${counted(twice, 'student', 'students')} twice</b>` : '';
  return html`<p class="m-ss-tally"><b>${named}</b> named · <b>${unnamed}</b> to name${more}</p>`;
}

const allBlankHtml = (s: ScanState) =>
  html`<div class="m-ss-card" role="listitem"><p class="m-ss-hint">Every page is left out as blank. Keep a page, or turn off Leave Out Blank Pages.</p><div class="m-ss-strip">${s.m.pages().map(({ no }) => tileHtml(s, no))}</div></div>`;

export function splitHtml(s: ScanState): SafeHtml {
  const [{ named, twice }, pieces] = [s.m.counts(), s.m.pieces()];
  const on = s.m.twice();
  const note = s.note ? html`<p class="m-ss-said" role="status">${s.note}</p>` : '';
  const cards = pieces.length ? pieces.map(p => cardHtml(s, p, on[p.sid], pieces.length)) : allBlankHtml(s);
  const clash = twice ? html`<p class="m-ss-hint is-bad">Change one of the names on two pieces first.</p>` : '';
  const can = s.m.canMatch() && !Object.keys(s.turning).length;
  const words = named === 1 ? 'Check the 1 Piece' : `Check the ${named} Pieces`;
  return html`<div class="m-ss-body">${note}${setHtml(s)}${tallyHtml(s)}<div class="m-ss-pieces" role="list" aria-label="Pieces">${cards}</div></div><div class="m-ss-foot">${clash}<button type="button" class="m-ss-primary" data-ss="check" ${off(!can)}>${words}</button></div>`;
}

/* ── One piece ──────────────────────────────────────────────── */

// "Avery is on pieces 5 and 9"
function twiceWords(st: ScanState['list'][number], ats: number[]): string {
  const nums = ats.map(at => String(at + 1));
  const last = nums.pop();
  return `${AddWorkSplitModel.first(st)} is on pieces ${nums.join(', ')} and ${last}`;
}

function noteOn(s: ScanState, sid: string, twice: number[] | undefined): string {
  if (!sid) return '';
  if (twice) return twiceWords(s.byId[sid], twice);
  return readWorkIn(s.cid, toStudentId(sid), toAssessmentId(s.aid)) ? 'Already has work in' : '';
}

/** The top of its first page, or that page small until the top is made. */
function cropHtml(s: ScanState, p: AwsPiece): SafeHtml {
  const crop = s.crops[p.first];
  const isSharp = !!crop && !!crop.url && crop.page === s.m.page(p.first)?.page;
  const src = isSharp ? crop.url : thumbOf(s, p.first);
  const pages = p.first === p.last ? `Page ${p.first}` : `Pages ${p.first}–${p.last}`;
  const img = src
    ? html`<img class="m-ss-crop-img${isSharp ? '' : ' is-thumb'}" data-crop="${p.first}" src="${src}" alt="Top of page ${p.first}">`
    : '';
  return html`<div class="m-ss-crop">${img}<span class="m-ss-range">Piece ${p.at + 1} · ${pages}</span></div>`;
}

function sizeHtml(p: AwsPiece, count: number): SafeHtml {
  const size = p.nos.length;
  const isLast = p.at === count - 1 || size >= AddWorkSplitModel.maxPiece();
  return html`<div class="m-ss-size"><button type="button" class="m-ss-small" data-ss="fewer" data-at="${p.at}" ${off(size < 2)}>One Page Fewer</button><span class="m-ss-count">${counted(size, 'page', 'pages')}</span><button type="button" class="m-ss-small" data-ss="more" data-at="${p.at}" ${off(isLast)}>One Page More</button></div>`;
}

function cardHtml(s: ScanState, p: AwsPiece, twice: number[] | undefined, count: number): SafeHtml {
  const [at, n, bad] = [p.at, p.at + 1, !!p.sid && !!twice];
  const name = p.sid && s.byId[p.sid] ? AddWorkSplitModel.full(s.byId[p.sid]) : '';
  const nameBox = html`<label class="m-ss-sr" for="m-ss-name-${at}">Who is on piece ${n}</label><input id="m-ss-name-${at}" class="m-ss-name${bad ? ' is-twice' : ''}" type="text" enterkeyhint="next" autocomplete="off" autocapitalize="words" spellcheck="false" placeholder="Type a name" value="${name}" data-at="${at}" aria-describedby="m-ss-note-${at}"><div class="m-ss-fits" id="m-ss-fits-${at}" role="group" aria-label="Students who fit" hidden></div><p class="m-ss-card-note${bad ? ' is-bad' : ''}" id="m-ss-note-${at}">${noteOn(s, p.sid, twice)}</p>`;
  const strip = html`<div class="m-ss-strip" role="group" aria-label="Pages of piece ${n}">${p.all.map(no => tileHtml(s, no))}</div>`;
  return html`<div class="m-ss-card${bad ? ' is-twice' : ''}${p.sid ? ' is-named' : ''}" role="listitem" data-at="${at}" data-first="${p.first}">${cropHtml(s, p)}${nameBox}${strip}${sizeHtml(p, count)}</div>`;
}

function tileHtml(s: ScanState, no: number): Markup {
  const p = s.m.page(no);
  if (!p) return '';
  const url = thumbOf(s, no);
  const img = url ? html`<img src="${url}" alt="">` : '';
  if (s.m.out(p))
    return html`<button type="button" class="m-ss-tile is-out" data-ss="keep" data-no="${no}" aria-label="Page ${no}, blank, left out. Keep it.">${img}<span class="m-ss-out-label">Blank · Left Out</span></button>`;
  const busy = !!s.turning[no];
  const leave =
    p.blank && s.m.leaveOut()
      ? html`<button type="button" class="m-ss-leave" data-ss="leaveOne" data-no="${no}" aria-label="Leave out page ${no}, blank">Leave Out</button>`
      : '';
  return html`<div class="m-ss-tile${p.blank ? ' is-kept' : ''}" data-no="${no}">${img}<span class="m-ss-tile-no" aria-hidden="true">${no}</span><button type="button" class="m-ss-turn" data-ss="turn" data-no="${no}" aria-label="${busy ? 'Turning page' : 'Turn page'} ${no}" ${busy ? raw('aria-disabled="true"') : ''}>${TURN_ICON}</button>${leave}</div>`;
}

/* ── Leaving ────────────────────────────────────────────────── */

function waitingWords(s: ScanState): string {
  if (s.phase === 'reading') return counted(s.read, 'page has', 'pages have') + ' been read.';
  return counted(s.m ? s.m.counts().pieces : 0, 'piece is waiting.', 'pieces are waiting.');
}

export const askHtml = (s: ScanState): SafeHtml =>
  html`<div class="m-ss-ask" role="alertdialog" aria-modal="true" aria-labelledby="m-ss-ask-title" aria-describedby="m-ss-ask-text"><div class="m-ss-ask-card"><h2 class="m-ss-ask-title" id="m-ss-ask-title">Leave without using this scan?</h2><p class="m-ss-ask-text" id="m-ss-ask-text">${waitingWords(s)}</p><button type="button" class="m-ss-primary is-danger" data-ss="leave">Leave</button><button type="button" class="m-ss-secondary" data-ss="stay">Stay</button></div></div>`;

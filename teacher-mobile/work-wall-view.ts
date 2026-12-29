// @ts-check
/* work-wall-view.ts — how the phone's Work Wall is drawn: the bar with its three orders and Grade in This Order, the row of
   filters, and a card per student under a heading for each level. What is on it is features/work-wall/model/wall.ts's;
   its look is teacher/work-wall.css with grade.css over it. */
import type { HandedInWork } from '../data-api/studentHandIns.ts';
import { LABELS } from '../features/work-wall/model/labels.ts';
import {
  type Wall,
  type WallCard,
  type WallChip,
  type WallSort,
  WALL_SORTS,
} from '../features/work-wall/model/wall.ts';
import { html, type SafeHtml } from '../shared/html.ts';

/** What is on screen, and what it was asked for with. */
export interface WallView {
  readonly cid: string;
  readonly aid: string;
  readonly title: string;
  readonly className: string;
  readonly sort: WallSort;
  readonly show: string;
  readonly by: string;
  readonly wall: Wall;
}

/** What a filter's button says it is: a level's own number, or the word for how the work stands. */
export const filterOf = ({ id, level }: Pick<WallChip, 'id' | 'level'>) => (level ? String(level) : id.toLowerCase());
/** The same for a button that sorts. */
export const sortOf = (id: WallSort) => id.toLowerCase();

const pressed = (isOn: boolean) => (isOn ? ' is-on' : '');

/* ── The bar and the filters ────────────────────────────────── */

const sortHtml = (view: WallView) =>
  WALL_SORTS.map(({ id, name }) => {
    const isOn = view.sort === id;
    return html`<button type="button" class="ww-seg-btn${pressed(isOn)}" data-ww="sort" data-sort="${sortOf(id)}" aria-pressed="${String(isOn)}">${name}</button>`;
  });

function barHtml(view: WallView) {
  const about = view.title + (view.className ? ' · ' + view.className : '');
  return html`<div class="ww-bar"><button type="button" class="ww-back" data-ww="close" aria-label="${LABELS.back}"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 6l-6 6 6 6"></path></svg></button><div class="ww-titles"><h2 class="ww-title" id="ww-title">${LABELS.workWall}</h2><span class="ww-sub">${about}</span></div><span class="ww-gap"></span><span class="ww-label" id="ww-sort-label">${LABELS.sort}</span><div class="ww-seg" role="group" aria-labelledby="ww-sort-label">${sortHtml(view)}</div><button type="button" class="ww-grade" data-ww="grade" ${view.wall.order.length ? '' : 'disabled'}><svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M7 4l13 8-13 8z"></path></svg>${LABELS.gradeInOrder}</button></div>`;
}

function pillHtml(chip: WallChip, isOn: boolean) {
  const kind = chip.level ? `ww-pill-lv ww-lv-${chip.level}` : 'ww-pill-work';
  const dot = chip.level ? html`<span class="ww-dot" aria-hidden="true"></span>` : '';
  return html`<button type="button" class="ww-pill ${kind}${chip.id === 'all' ? ' ww-pill-all' : ''}${pressed(isOn)}" data-ww="filter" data-filter="${filterOf(chip)}" aria-pressed="${String(isOn)}">${dot}${chip.name} ${chip.count}</button>`;
}

/** Whole Piece, or one criterion or competency of it: a form row, as the phone's others are. */
function byHtml({ wall, by }: WallView) {
  if (!wall.by) return '';
  const { label, choices } = wall.by;
  const chosen = choices.some(({ id }) => id === by) ? by : '';
  const options = choices.map(
    ({ id, name }) => html`<option value="${id}" ${id === chosen ? 'selected' : ''}>${name}</option>`,
  );
  return html`<div class="ww-by-row m-form-row m-form-pick"><label class="ww-label" for="ww-by">${label}</label><select id="ww-by" class="ww-by" data-ww="by">${options}</select></div>`;
}

/* ── The cards ──────────────────────────────────────────────── */

/** The first lines of some writing, on a sheet where a page's picture would be. */
const sheetHtml = ([title, ...lines]: HandedInWork['writing'], name: string) =>
  html`<span class="wr-thumb" role="img" aria-label="${name}’s writing"><span class="wr-thumb-title">${title}</span>${lines.map(line => html`<span class="wr-thumb-line">${line}</span>`)}</span>`;

function pictureHtml({ studentId, name, handedIn, noPage }: WallCard) {
  if (handedIn?.writing.length) return sheetHtml(handedIn.writing, name);
  if (handedIn?.pages.length)
    return html`<img class="ww-img" data-work-pic data-sid="${studentId}" alt="${name}'s first page" loading="lazy">`;
  // The phone has never said that a link is in.
  return html`<span class="ww-nopic">${noPage === LABELS.aLink ? LABELS.noWork : noPage}</span>`;
}

function chipHtml({ mark, level, isToGrade, isDraft }: WallCard) {
  if (!mark) return '';
  const kind = (isToGrade ? 'is-tograde' : `ww-lv-${level}`) + (isDraft ? ' is-draft' : '');
  if (!isDraft) return html`<span class="ww-chip ${kind}">${mark}</span>`;
  return html`<span class="ww-chip ${kind}" title="${LABELS.draftTip}">${mark}<span class="ww-sr">, ${LABELS.draftTip}</span></span>`;
}

function cardHtml({ cid, aid }: WallView, card: WallCard) {
  const isEmpty = !card.handedIn?.pages.length && !card.handedIn?.writing.length;
  const pages = card.pages ? html`<span class="ww-count">${card.pages}</span>` : '';
  return html`<button type="button" class="ww-card${isEmpty ? ' is-empty' : ''}" data-ww="open" data-sid="${card.studentId}" data-cid="${cid}" data-aid="${aid}"><span class="ww-pic">${pictureHtml(card)}${pages}</span><span class="ww-foot"><span class="ww-name">${card.name}</span>${chipHtml(card)}</span></button>`;
}

function groupHtml(view: WallView, { name, level, count, cards }: Wall['groups'][number]) {
  const dot = level ? html`<span class="ww-dot ww-lv-${level}" aria-hidden="true"></span>` : '';
  const head = name ? html`<h3 class="ww-group-head">${dot}${name}<span class="ww-group-n">${count}</span></h3>` : '';
  return html`<section class="ww-group">${head}<div class="ww-grid">${cards.map(card => cardHtml(view, card))}</div></section>`;
}

export function wallHtml(view: WallView): SafeHtml {
  const { wall, show } = view;
  const groups = wall.groups.length
    ? wall.groups.map(group => groupHtml(view, group))
    : html`<p class="ww-empty">${LABELS.noneMatch}</p>`;
  return html`<div class="ww-page" role="dialog" aria-modal="true" aria-labelledby="ww-title">${barHtml(view)}<div class="ww-filters"><div class="ww-pills">${wall.chips.map(chip => pillHtml(chip, chip.id === show))}</div><span class="ww-gap"></span>${byHtml(view)}</div><div class="ww-scroll">${groups}</div></div>`;
}

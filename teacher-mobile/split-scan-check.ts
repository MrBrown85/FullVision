// @ts-check
/* split-scan-check.ts — Split a Scan's last step on the phone: each student named, with their pages and what they have in,
   then Add Work, one student and one write after another. */
import type { WorkIn } from '../data-api/addWork.ts';
import { readWorkIn } from '../data-api/addWork.ts';
import { toAssessmentId, toStudentId } from '../data-api/ids.ts';
import { type HowAdded, sendPages } from '../data-api/sendWork.ts';
import type { WorkPage } from '../data-api/workPages.ts';
import { html, type SafeHtml } from '../shared/html.ts';
import { AddWorkSplitModel } from '../teacher/add-work-split-model.ts';
import { AddWorkStage } from '../teacher/add-work-stage.ts';
import { counted, type ScanStage, type ScanState } from './split-scan-model.ts';
import { thumbOf } from './split-scan-pictures.ts';

type Row = ReturnType<ScanStage['rows']>[number];

const CHOICE_WORDS: Record<string, string> = {
  add: 'Add as More Pages',
  replace: 'Replace Them',
  skip: 'Skip',
};

function alreadyWords(work: WorkIn | null): string {
  if (!work) return 'Nothing in';
  if (work.isOnPaper) return 'Handed in on paper';
  const what = work.photos ? counted(work.photos, 'photo', 'photos') + ' in' : 'Handed in';
  return what + (work.day ? `, ${work.day}` : '');
}

/** The students with pages waiting. */
export const waitingRows = (stage: ScanStage | null): Row[] =>
  stage ? stage.rows().filter(({ pieces }) => pieces.length) : [];

function choicesHtml(s: ScanState, stage: ScanStage, { sid, choice }: Row): SafeHtml | '' {
  const choices = stage.choices(sid);
  if (!choices.length) return '';
  const off = s.run && s.run.busy ? 'disabled' : '';
  const buttons = choices.map(c => {
    const on = choice === c;
    return html`<button type="button" class="m-ss-choice${on ? ' is-on' : ''}" data-ss="choice" data-sid="${sid}" data-choice="${c}" aria-pressed="${String(on)}" ${off}>${CHOICE_WORDS[c]}</button>`;
  });
  return html`<div class="m-ss-choices" role="group" aria-label="What to do with ${AddWorkSplitModel.first(s.byId[sid])}’s work">${buttons}</div>`;
}

function rowHtml(s: ScanState, stage: ScanStage, row: Row): SafeHtml {
  const { sid, pieces, choice, note } = row;
  const pages = pieces.reduce((n, piece) => n + piece.pages.length, 0);
  const from = pieces.map(piece => (piece.from || '').replace(/^Scan, /, '')).join(', ');
  const first = s.firsts[pieces[0].id];
  const src = first ? s.crops[first]?.url || thumbOf(s, first) : '';
  const img = src ? html`<img class="m-ss-row-img" src="${src}" alt="">` : '';
  const text = html`<div class="m-ss-row-text"><span class="m-ss-row-name">${AddWorkSplitModel.full(s.byId[sid])}</span><span class="m-ss-row-sub">${counted(pages, 'page', 'pages')} · ${from}</span><span class="m-ss-row-sub">${alreadyWords(s.had[sid])}</span></div>`;
  const gone = choice === 'replace' ? html`<p class="m-ss-row-note is-bad">Deleted photos can’t come back.</p>` : '';
  return html`<div class="m-ss-row" role="listitem" data-sid="${sid}">${img}${text}${choicesHtml(s, stage, row)}${gone}${note ? html`<p class="m-ss-row-note">${note}</p>` : ''}</div>`;
}

function saidHtml(s: ScanState): (SafeHtml | '')[] {
  return [
    s.note ? html`<p class="m-ss-said" role="status">${s.note}</p>` : '',
    s.run && s.run.said ? html`<p class="m-ss-said" role="alert">${s.run.said}</p>` : '',
    s.added
      ? html`<p class="m-ss-done" role="status">Work added for ${counted(s.added, 'student', 'students')}.</p>`
      : '',
  ];
}

/** The pieces with no name, and the way back to them. */
function leftHtml(s: ScanState): SafeHtml | '' {
  const left = s.m ? s.m.counts().unnamed : 0;
  if (!left) return '';
  const canGoBack = s.phase === 'done' || (s.run && !s.run.busy);
  const back = canGoBack
    ? html`<button type="button" class="m-ss-secondary" data-ss="toSplit">Back to the Pieces</button>`
    : '';
  return html`<p class="m-ss-hint">${counted(left, 'piece has', 'pieces have')} no name yet. They stay on the scan.</p>${back}`;
}

function footHtml(s: ScanState, isAnyWaiting: boolean): SafeHtml {
  if (s.run && s.run.busy) return html`<p class="m-ss-wait-line" role="status">${s.run.line || 'Adding…'}</p>`;
  if (!isAnyWaiting || !s.stage) return html`<button type="button" class="m-ss-primary" data-ss="cancel">Done</button>`;
  const can = s.stage.counts().ready && !(s.run && s.run.stopped);
  return html`<button type="button" class="m-ss-primary" data-ss="add" ${can ? '' : 'disabled'}>${s.stage.buttonLabel()}</button>`;
}

export function checkHtml(s: ScanState): SafeHtml {
  const { stage } = s;
  const rows = waitingRows(stage);
  const list =
    stage && rows.length
      ? html`<div class="m-ss-rows" role="list" aria-label="Students">${rows.map(row => rowHtml(s, stage, row))}</div>`
      : '';
  return html`<div class="m-ss-body">${saidHtml(s)}${list}${leftHtml(s)}</div><div class="m-ss-foot">${footHtml(s, rows.length > 0)}</div>`;
}

/* ── Adding ─────────────────────────────────────────────────── */

/** Adds each student's own pages. `tell`: how many are done. → what the run came to, and who was added. */
export async function addAll(s: ScanState, stage: ScanStage, tell: (done: number, of: number) => void) {
  const sent: Record<string, boolean> = {};
  const assessmentId = toAssessmentId(s.aid);
  const send = async (sid: string, pages: unknown, how: HowAdded) => {
    const cell = { classId: s.cid, studentId: toStudentId(sid), assessmentId };
    // The pages are the scan's own, which data-api/workPages.ts made.
    const { why, room } = await sendPages(cell, pages as WorkPage[], how, s.had[sid]?.seen ?? '');
    if (!why) sent[sid] = true;
    // Changed since it was shown: the row shows it as it is now, and asks again.
    else if (why === 'already_sent' || why === 'on_paper' || why === 'nothing_sent')
      s.had[sid] = readWorkIn(cell.classId, cell.studentId, assessmentId);
    return { result: why ?? 'sent', room };
  };
  const out = await AddWorkStage.run(
    stage,
    {
      add: (sid, pages, mode) => send(sid, pages, mode === 'add' ? 'add' : 'new'),
      replace: (sid, pages) => send(sid, pages, 'replace'),
      paper: () => Promise.resolve({ result: 'sent', marked: 0, submissions: [] }),
    },
    { alive: () => !s.open.signal.aborted, progress: tell },
  );
  return { out, sent };
}

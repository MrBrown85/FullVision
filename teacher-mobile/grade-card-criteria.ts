// @ts-check
/* grade-card-criteria.ts — a rubric criterion on a grading card: its levels, checks and comment. */

import type { MarkingLevel, MarkingRow } from '../data-api/marking.ts';
import { readMarked } from '../data-api/marking.ts';
import type { Cell } from '../data-api/marks.ts';
import { readSuggested } from '../data-api/suggestions.ts';
import { PROF_LABELS, scoreLevelText } from '../shared/constants.ts';
import { _critComment, MCritOwn } from './crit-own.ts';
import { Grading } from './grade-shared.ts';
import {
  _critState,
  _findCriterion,
  type FoundCriterion,
  _keyNow,
  _levelAt,
  _ownLabel,
  type OwnRubric,
} from './grade-rubric.ts';

const MC = window.MComponents;

// What a control on a criterion says of whose mark it is.
// html-safe: ids are ours
const _critIds = (cell: Cell, row: MarkingRow) =>
  ' data-sid="' + cell.studentId + '" data-aid="' + cell.assessmentId + '" data-critid="' + row.id + '"';

// The six score buttons, number over word, in the class's order.
// html-safe: score names are fixed words; ids are ours; scores are numbers
function _sixBtnsHtml(cell: Cell, { marking, row }: FoundCriterion, current: number) {
  return marking.levels
    .map(function (level) {
      const on = current === level.key;
      return (
        '<button class="m-score-btn m-level-btn m-six-btn' +
        (on ? ' m-score-active' : '') +
        '" data-action="m-grade-crit" data-score="' +
        level.key +
        '" data-tone="' +
        level.level +
        '"' +
        _critIds(cell, row) +
        ' aria-pressed="' +
        on +
        '" aria-label="' +
        MC.esc(_ownLabel(level) + ', counts as ' + level.countsAs) +
        '"><span class="m-level-fig">' +
        level.key +
        '</span></button>'
      );
    })
    .join('');
}
// The level the ticked boxes come to, 0 until all of one level's are ticked. Null for a criterion with none.
const _suggestedKey = (cell: Cell, row: MarkingRow): number | null =>
  readSuggested(cell.classId, cell.studentId, cell.assessmentId)[row.id] ?? null;

export function _checklistHtml(cell: Cell, { marking, row }: FoundCriterion) {
  const ticked = readMarked(cell.classId, cell.studentId, cell.assessmentId).ticked;
  const suggested = _suggestedKey(cell, row) || 0;
  // On a Six-Point rubric the levels are its six scores, in their words.
  const cur = _keyNow(cell, row.id);
  const name = function (level: MarkingLevel | undefined) {
    return marking.hasOwnLevels ? _ownLabel(level) : level ? _levelName(level.key) : '';
  };
  const head = suggested ? 'Suggested: ' + name(_levelAt(marking, suggested)) : 'No Level Suggested Yet';
  const hint = !suggested
    ? 'Tick what you saw. A level is suggested when all of its boxes are ticked.'
    : cur && cur !== suggested
      ? 'You picked ' + name(_levelAt(marking, cur)) + '. Ticks keep your choice until you clear the level.'
      : // The level already matches the ticks: nothing to explain.
        '';
  let html =
    '<div class="m-checklist"><div class="m-checklist-head">' +
    MC.esc(head) +
    '</div>' +
    (hint ? '<div class="m-checklist-hint">' + MC.esc(hint) + '</div>' : '');
  marking.levels.forEach(function (level) {
    const boxes = row.levels.find(({ key }) => key === level.key)?.checks || [];
    if (!boxes.length) return;
    html +=
      '<div class="m-checklist-level"><div class="m-checklist-level-name l' +
      level.level +
      '">' +
      MC.esc(name(level)) +
      '</div>';
    boxes.forEach(function (check) {
      html +=
        '<label class="m-check"><input type="checkbox" data-action="m-grade-tick"' +
        _critIds(cell, row) +
        ' data-checkid="' +
        check.id +
        '"' +
        (ticked.indexOf(check.id) >= 0 ? ' checked' : '') +
        '><span>' +
        MC.esc(check.words) +
        '</span></label>';
    });
    html += '</div>';
  });
  return html + '</div>';
}
// html-safe: criterion names go through MC.esc; level words are constants; ids are ours; indexes are numbers
export function _notScoredHtml(cell: Cell, { marking, rows }: OwnRubric) {
  return (
    '<div class="m-paper-crits">' +
    rows
      .map(function (row, i: number) {
        const level = _critState(cell, row.id).level;
        const now = !level
          ? 'Not scored'
          : marking.hasOwnLevels
            ? _ownLabel(_levelAt(marking, _keyNow(cell, row.id)))
            : scoreLevelText(level);
        return (
          '<button type="button" class="m-paper-crit" data-action="m-paper-crit" data-sid="' +
          cell.studentId +
          '" data-aid="' +
          cell.assessmentId +
          '" data-idx="' +
          i +
          '"><span class="m-paper-crit-name">' +
          MC.esc(row.name) +
          '</span><span class="m-paper-crit-now">' +
          MC.esc(now) +
          '</span><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 18l6-6-6-6"/></svg></button>'
        );
      })
      .join('') +
    '</div>'
  );
}
// A level's name, for a group of boxes and the ± row: a word, not a grade.
function _levelName(lv: number) {
  return (PROF_LABELS as Record<number, string>)[lv] || '';
}
// A criterion's four level buttons (MC.levelButtonsHTML).
function _critLevelBtnsHtml(cell: Cell, { marking, row }: FoundCriterion, state: PhoneLevelState) {
  return MC.levelButtonsHTML({
    order: marking.levels.map(({ key }) => key),
    level: state.level,
    mod: state.mod,
    mixed: state.mixed,
    action: 'm-grade-crit',
    attrs: _critIds(cell, row),
  });
}
/* The words behind a Standard rubric's chevron: what each level looks
       like for this criterion, in the order of the track. */
// html-safe: titles and descriptors go through MC.esc; tones and levels are numbers
function _levelWordsHtml({ marking, row }: FoundCriterion) {
  const items = marking.levels
    .map(function (level) {
      const text = (row.levels.find(({ key }) => key === level.key)?.words || '').trim();
      if (!text) return '';
      return (
        '<div class="m-level-words-item l' +
        level.level +
        '"><div class="m-level-words-name">' +
        MC.esc(marking.hasOwnLevels ? _ownLabel(level) : _levelName(level.key)) +
        '</div><div class="m-level-words-text">' +
        MC.esc(text) +
        '</div></div>'
      );
    })
    .join('');
  return items ? '<div class="m-level-words">' + items + '</div>' : '';
}
/* The board's "Suggested: Proficient" over the levels, from the ticks
       (an Advanced criterion whose checklist is closed; an open one says it
       in its own head). */
// html-safe: the words go through MC.esc; the tone is a number
function _suggestedHtml(cell: Cell, { marking, row }: FoundCriterion) {
  const level = _levelAt(marking, _suggestedKey(cell, row) || 0);
  return level
    ? '<div class="m-crit-suggested l' +
        level.level +
        '">' +
        MC.esc('Suggested: ' + (marking.hasOwnLevels ? _ownLabel(level) : scoreLevelText(level.key))) +
        '</div>'
    : '';
}
/* The criterion's name: a button with a chevron when there is more behind
       it, an Advanced Rubric's checklist or a Standard rubric's level words. */
// html-safe: the name goes through MC.esc; ids are ours; the count is a number
function _critNameHtml(cell: Cell, row: MarkingRow, more: { advanced: boolean; open: boolean } | null) {
  const name = MC.esc(row.name);
  if (!more) return '<span class="m-crit-name">' + name + '</span>';
  const ticked = readMarked(cell.classId, cell.studentId, cell.assessmentId).ticked;
  const count = row.levels.flatMap(({ checks }) => checks).filter(({ id }) => ticked.includes(id)).length;
  return (
    '<button type="button" class="m-crit-name m-crit-toggle" data-action="m-grade-checks"' +
    _critIds(cell, row) +
    ' aria-expanded="' +
    more.open +
    '" aria-label="' +
    name +
    (more.advanced ? ', checklist, ' + count + ' ticked' : ', what each level looks like') +
    '"><span>' +
    name +
    '</span><svg class="m-chev" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg></button>'
  );
}
/* One criterion: its name, − and + and the comment beside it, then the track.
       `more`: a ⋯ after the comment button (a row of a group's split card, teacher-mobile/grade-group-rows.ts). */
// html-safe: names and descriptors go through MC.esc; ids and levels are ours or numbers; _checklistHtml, _levelWordsHtml, MCritOwn.html and MC.levelButtonsHTML are checked
export function _criterionGroupHtml(cell: Cell, critId: string, more?: string) {
  const found = _findCriterion(cell.classId, cell.assessmentId, critId);
  if (!found) return '';
  const row = found.row;
  const state = _critState(cell, row.id);
  // A Six-Point criterion: six scores, no ±, an Advanced checklist.
  const six = found.marking.hasOwnLevels;
  const current = six ? _levelAt(found.marking, _keyNow(cell, row.id)) : undefined;
  const btns = six ? _sixBtnsHtml(cell, found, current ? current.key : 0) : _critLevelBtnsHtml(cell, found, state);
  const advanced = found.marking.kind === 'advanced' && row.levels.some(({ checks }) => checks.length > 0);
  const detail = advanced || row.levels.some(({ words }) => !!words.trim());
  const open = detail && !!Grading._openChecks[cell.studentId + ':' + cell.assessmentId + ':' + row.id];
  return (
    '<div class="m-score-group m-crit-group" data-sid="' +
    cell.studentId +
    '" data-critid="' +
    row.id +
    '" data-level="' +
    (six ? (current ? current.level : 0) : state.level) +
    '"><div class="m-crit-head">' +
    _critNameHtml(cell, row, detail ? { advanced: advanced, open: open } : null) +
    '<div class="m-crit-tools">' +
    (six ? '' : _fineTuneHtml(_critIds(cell, row), state.level, state.mod, row.name)) +
    _critCommentBtnHtml(cell, row) +
    (more || '') +
    '</div></div>' +
    (advanced && !open ? _suggestedHtml(cell, found) : '') +
    '<div class="m-score-btns' +
    (six ? ' m-six-btns' : '') +
    '" role="radiogroup" aria-label="' +
    (six ? 'Score' : 'Level') +
    ' for ' +
    MC.esc(row.name) +
    '">' +
    btns +
    '</div>' +
    (six ? '<div class="m-six-now">' + MC.esc(_ownLabel(current)) + '</div>' : '') +
    (open ? (advanced ? _checklistHtml(cell, found) : _levelWordsHtml(found)) : '') +
    _critCommentHtml(cell, row) +
    MCritOwn.html(cell, row.id) +
    '</div>'
  );
}
/* The criterion's comment (rubric_score.comment), as the desktop's speech
       bubble: it prints under the criterion on the rubric handout. Hidden
       behind the Comment button until there is one, so a rubric with many
       criteria doesn't fill with empty boxes. One line that grows as the
       teacher types; it saves like the Overall Comment. Under an empty box
       that is open, the last comment the teacher wrote on this criterion
       waits as a suggestion (MGradeLook.suggestion); a tap fills it in. */
function _critCommentHtml(cell: Cell, row: MarkingRow) {
  const text = _critComment(cell, row.id);
  return (
    '<textarea class="m-crit-comment" rows="1" maxlength="500" placeholder="Comment" aria-label="Comment on ' +
    MC.esc(row.name) +
    '"' +
    _critIds(cell, row) +
    (text ? '' : ' hidden') +
    '>' +
    MC.esc(text) +
    '</textarea>' +
    // Filled from what was last written when the box opens (openCritComment).
    '<button type="button" class="m-crit-suggest" data-action="m-grade-suggest"' +
    _critIds(cell, row) +
    ' hidden><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 12a8 8 0 1 1-2.5-5.8M20 4v5h-5"/></svg><span></span></button>'
  );
}
/* The criterion's Comment button (the board): a round icon beside its
       name. Filled once there is a comment, which then reads as a note under
       the levels. */
// html-safe: the name goes through MC.esc; the ids are ours; the rest is fixed markup.
function _critCommentBtnHtml(cell: Cell, row: MarkingRow) {
  const has = !!_critComment(cell, row.id) || MCritOwn.hasLines(cell, row.id);
  return (
    '<button type="button" class="m-crit-comment-btn' +
    (has ? ' is-on' : '') +
    '" data-action="m-grade-crit-comment"' +
    _critIds(cell, row) +
    ' aria-label="' +
    MC.esc((has ? 'Edit the comment on ' : 'Comment on ') + row.name) +
    '"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round" aria-hidden="true"><path d="M4 5h16v11H9l-5 4z"/></svg></button>'
  );
}
/* ── + / − on a level: Fine-tune <level>, − Minus and + Plus ── */
// html-safe: attrs are our ids; the label goes through MC.esc; the buttons are MC.fineTuneButtonsHTML's fixed markup
export function _fineTuneHtml(attrs: string, level: number, mod: number, name: string) {
  return (
    '<div class="m-score-mods"' +
    attrs +
    ' data-name="' +
    MC.esc(name) +
    '" role="group" aria-label="' +
    MC.esc(MC.fineTuneLabel(level, name)) +
    '">' +
    MC.fineTuneButtonsHTML(level, mod) +
    '</div>'
  );
}

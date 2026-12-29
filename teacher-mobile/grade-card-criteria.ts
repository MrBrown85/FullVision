// @ts-check
/* grade-card-criteria.ts — a rubric criterion on a grading card: its levels, checks and comment. */

import { Grading } from './grade-shared.ts';
import { MCritOwn } from './crit-own.ts';
import { RubricChecks } from '../shared/rubric-checks.ts';
import { _critState, _isAdvanced, _isSix, _ownRubric, _sixNow, _sixOf } from './grade-rubric.ts';

const MC = window.MComponents;

// The six score buttons, number over word, in the class's order.
// html-safe: score names are fixed words; ids are ours; scores are numbers
function _sixBtnsHtml(cid: string, st: FvStudent, assessment: FvAssessment, crit: PhoneCriterion, current: number) {
  var rubric = _ownRubric(cid, assessment);
  return RubricScale.keys(rubric, levelOrderFor(cid))
    .map(function (k: number) {
      var on = current === k;
      var s = RubricScale.toStored(rubric, k) as RsStored;
      return (
        '<button class="m-score-btn m-level-btn m-six-btn' +
        (on ? ' m-score-active' : '') +
        '" data-action="m-grade-crit" data-score="' +
        k +
        '" data-tone="' +
        RubricScale.tone(rubric, k) +
        '" data-sid="' +
        st.id +
        '" data-aid="' +
        assessment.id +
        '" data-critid="' +
        crit.id +
        '" aria-pressed="' +
        on +
        '" aria-label="' +
        MC.esc(RubricScale.label(rubric, k) + ', counts as ' + scoreLevelText(s.level, s.mod)) +
        '"><span class="m-level-fig">' +
        k +
        '</span></button>'
      );
    })
    .join('');
}
export function _checklistHtml(cid: string, sid: string, aid: string, crit: PhoneCriterion, state: PhoneLevelState) {
  var ticked = getRubricCheckIds(cid, sid, aid);
  var suggested = RubricChecks.suggestedLevel(crit, ticked);
  // On a Six-Point rubric the levels are its six scores, in their words.
  var six = _sixOf(cid, aid);
  var cur = six ? _sixNow(six, state) : state.level;
  var word = 'level';
  var name = function (lv: number) {
    return six ? RubricScale.label(six, lv) : (PROF_LABELS as Record<number, string>)[lv];
  };
  var head = suggested ? 'Suggested: ' + name(suggested) : 'No Level Suggested Yet';
  var hint = !suggested
    ? 'Tick what you saw. A ' + word + ' is suggested when all of its boxes are ticked.'
    : cur && cur !== suggested
      ? 'You picked ' + name(cur) + '. Ticks keep your choice until you clear the ' + word + '.'
      : // The level already matches the ticks: nothing to explain.
        '';
  var html =
    '<div class="m-checklist"><div class="m-checklist-head">' +
    MC.esc(head) +
    '</div>' +
    (hint ? '<div class="m-checklist-hint">' + MC.esc(hint) + '</div>' : '');
  (six ? RubricScale.keys(six, levelOrderFor(cid)) : levelOrderFor(cid)).forEach(function (lv: number) {
    var boxes = RubricChecks.checksAt(crit, lv);
    if (!boxes.length) return;
    html +=
      '<div class="m-checklist-level"><div class="m-checklist-level-name l' +
      (six ? RubricScale.tone(six, lv) : lv) +
      '">' +
      name(lv) +
      '</div>';
    boxes.forEach(function (check) {
      html +=
        '<label class="m-check"><input type="checkbox" data-action="m-grade-tick" data-sid="' +
        sid +
        '" data-aid="' +
        aid +
        '" data-critid="' +
        crit.id +
        '" data-checkid="' +
        check.id +
        '"' +
        (ticked.indexOf(check.id) >= 0 ? ' checked' : '') +
        '><span>' +
        MC.esc(check.label) +
        '</span></label>';
    });
    html += '</div>';
  });
  return html + '</div>';
}
// Not-in cards whose criteria were opened from Grade From Paper, by "sid:aid".

// html-safe: criterion names go through MC.esc; level words are constants; ids are ours; indexes are numbers
export function _notScoredHtml(cid: string, st: FvStudent, assessment: FvAssessment, rubric: FvRubric) {
  return (
    '<div class="m-paper-crits">' +
    (rubric.criteria || [])
      .map(function (crit: PhoneCriterion, i: number) {
        var state = _critState(cid, st.id, assessment.id, crit);
        var now = !state.level
          ? 'Not scored'
          : _isSix(rubric)
            ? RubricScale.label(rubric, _sixNow(rubric, state))
            : scoreLevelText(state.level);
        return (
          '<button type="button" class="m-paper-crit" data-action="m-paper-crit" data-sid="' +
          st.id +
          '" data-aid="' +
          assessment.id +
          '" data-idx="' +
          i +
          '"><span class="m-paper-crit-name">' +
          MC.esc(crit.name || 'Criterion') +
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
export function _levelName(lv: number) {
  return (PROF_LABELS as Record<number, string>)[lv] || '';
}
// A criterion's four level buttons (MC.levelButtonsHTML).
function _critLevelBtnsHtml(
  cid: string,
  st: FvStudent,
  assessment: FvAssessment,
  crit: PhoneCriterion,
  state: PhoneLevelState,
) {
  return MC.levelButtonsHTML({
    order: levelOrderFor(cid),
    level: state.level || 0,
    mod: state.mod,
    mixed: state.mixed,
    action: 'm-grade-crit',
    attrs: ' data-sid="' + st.id + '" data-aid="' + assessment.id + '" data-critid="' + crit.id + '"',
  });
}
// A criterion's Fine-tune row.
function _critFineTuneHtml(st: FvStudent, assessment: FvAssessment, crit: PhoneCriterion, state: PhoneLevelState) {
  return _fineTuneHtml(
    ' data-sid="' + st.id + '" data-aid="' + assessment.id + '" data-critid="' + crit.id + '"',
    state.mixed ? 0 : state.level,
    state.mod,
    crit.name || 'Criterion',
  );
}
/* The words behind a Standard rubric's chevron: what each level looks
       like for this criterion, in the order of the track. */
// html-safe: titles and descriptors go through MC.esc; tones and levels are numbers
function _levelWordsHtml(cid: string, rubric: FvRubric, crit: PhoneCriterion) {
  var six = _isSix(rubric);
  var keys = six ? RubricScale.keys(six, levelOrderFor(cid)) : levelOrderFor(cid);
  var items = keys
    .map(function (k: number) {
      var text = String((crit.levels && (crit.levels as Record<string, string>)[k]) || '').trim();
      if (!text) return '';
      return (
        '<div class="m-level-words-item l' +
        (six ? RubricScale.tone(six, k) : k) +
        '"><div class="m-level-words-name">' +
        MC.esc(six ? RubricScale.label(six, k) : _levelName(k)) +
        '</div><div class="m-level-words-text">' +
        MC.esc(text) +
        '</div></div>'
      );
    })
    .join('');
  return items ? '<div class="m-level-words">' + items + '</div>' : '';
}
function _hasLevelWords(crit: PhoneCriterion) {
  return Object.keys(crit.levels || {}).some(function (k) {
    return !!String((crit.levels as Record<string, string>)[k] || '').trim();
  });
}
/* One criterion: its name (a button with a chevron when there is more
       behind it: an Advanced Rubric's checklist, a Standard rubric's level
       words), − and + and the comment beside it, then the track. */
/* The board's "Suggested: Proficient" over the levels, from the ticks
       (`show`: an Advanced criterion whose checklist is closed; an open one
       says it in its own head). */
// html-safe: the words go through MC.esc; the tone is a number
// html-safe: names and descriptors go through MC.esc; ids and levels are ours or numbers; _checklistHtml, _levelWordsHtml, MCritOwn.html and MC.levelButtonsHTML are checked
function _suggestedHtml(
  cid: string,
  st: FvStudent,
  assessment: FvAssessment,
  crit: PhoneCriterion,
  six: FvRubric | null | undefined,
  show: boolean,
) {
  var suggested = show ? RubricChecks.suggestedLevel(crit, getRubricCheckIds(cid, st.id, assessment.id)) : 0;
  return suggested
    ? '<div class="m-crit-suggested l' +
        (six ? RubricScale.tone(six, suggested) : suggested) +
        '">' +
        MC.esc('Suggested: ' + (six ? RubricScale.label(six, suggested) : scoreLevelText(suggested))) +
        '</div>'
    : '';
}
// `more`: a ⋯ after the comment button (a row of a group's split card, teacher-mobile/grade-group-rows.js).
export function _criterionGroupHtml(
  cid: string,
  st: FvStudent,
  assessment: FvAssessment,
  rubric: FvRubric,
  crit: PhoneCriterion,
  more?: string,
) {
  var state = _critState(cid, st.id, assessment.id, crit);
  // A Six-Point criterion: six scores, no ±, an Advanced checklist.
  var six = _isSix(rubric);
  var btns = six
    ? _sixBtnsHtml(cid, st, assessment, crit, _sixNow(six, state))
    : _critLevelBtnsHtml(cid, st, assessment, crit, state);
  var advanced = _isAdvanced(rubric) && RubricChecks.hasChecks(crit);
  var detail = advanced || _hasLevelWords(crit);
  var open = detail && !!Grading._openChecks[st.id + ':' + assessment.id + ':' + crit.id];
  var name = MC.esc(crit.name || 'Criterion');
  var nameEl = '<span class="m-crit-name">' + name + '</span>';
  if (detail) {
    var count = (advanced ? RubricChecks.tickedCount(crit, getRubricCheckIds(cid, st.id, assessment.id)) : null) as {
      ticked: number;
      total: number;
    };
    nameEl =
      '<button type="button" class="m-crit-name m-crit-toggle" data-action="m-grade-checks" data-sid="' +
      st.id +
      '" data-aid="' +
      assessment.id +
      '" data-critid="' +
      crit.id +
      '" aria-expanded="' +
      open +
      '" aria-label="' +
      name +
      (advanced ? ', checklist, ' + count.ticked + ' ticked' : ', what each level looks like') +
      '"><span>' +
      name +
      '</span><svg class="m-chev" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg></button>';
  }
  var sixNow = six ? _sixNow(six, state) : 0;
  return (
    '<div class="m-score-group m-crit-group" data-sid="' +
    st.id +
    '" data-critid="' +
    crit.id +
    '" data-level="' +
    (six ? (sixNow ? (RubricScale.toStored(six, sixNow) as RsStored).level : 0) : state.mixed ? 0 : state.level || 0) +
    '"><div class="m-crit-head">' +
    nameEl +
    '<div class="m-crit-tools">' +
    (six ? '' : _critFineTuneHtml(st, assessment, crit, state)) +
    _critCommentBtnHtml(cid, st.id, assessment.id, crit) +
    (more || '') +
    '</div></div>' +
    _suggestedHtml(cid, st, assessment, crit, six, advanced && !open) +
    '<div class="m-score-btns' +
    (six ? ' m-six-btns' : '') +
    '" role="radiogroup" aria-label="' +
    (six ? 'Score' : 'Level') +
    ' for ' +
    name +
    '">' +
    btns +
    '</div>' +
    (six ? '<div class="m-six-now">' + (sixNow ? MC.esc(RubricScale.label(six, sixNow)) : '') + '</div>' : '') +
    (open
      ? advanced
        ? _checklistHtml(cid, st.id, assessment.id, crit, state)
        : _levelWordsHtml(cid, rubric, crit)
      : '') +
    _critCommentHtml(cid, st.id, assessment.id, crit) +
    MCritOwn.html(cid, st.id, assessment, crit) +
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
function _critCommentHtml(cid: string, sid: string, aid: string, crit: PhoneCriterion) {
  var text = getRubricCriterionComment(cid, sid, aid, crit);
  return (
    '<textarea class="m-crit-comment" rows="1" maxlength="500" placeholder="Comment" aria-label="Comment on ' +
    MC.esc(crit.name || 'criterion') +
    '" data-sid="' +
    sid +
    '" data-aid="' +
    aid +
    '" data-critid="' +
    crit.id +
    '"' +
    (text ? '' : ' hidden') +
    '>' +
    MC.esc(text) +
    '</textarea>' +
    // Filled from what was last written when the box opens (openCritComment).
    '<button type="button" class="m-crit-suggest" data-action="m-grade-suggest" data-sid="' +
    sid +
    '" data-aid="' +
    aid +
    '" data-critid="' +
    crit.id +
    '" hidden><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 12a8 8 0 1 1-2.5-5.8M20 4v5h-5"/></svg><span></span></button>'
  );
}
/* The criterion's Comment button (the board): a round icon beside its
       name. Filled once there is a comment, which then reads as a note under
       the levels. */
// html-safe: the name goes through MC.esc; sid, aid and critId are ids; the rest is fixed markup.
function _critCommentBtnHtml(cid: string, sid: string, aid: string, crit: PhoneCriterion) {
  var has = !!getRubricCriterionComment(cid, sid, aid, crit) || MCritOwn.lines(cid, sid, aid, crit).length > 0;
  var name = crit.name || 'criterion';
  return (
    '<button type="button" class="m-crit-comment-btn' +
    (has ? ' is-on' : '') +
    '" data-action="m-grade-crit-comment" data-sid="' +
    sid +
    '" data-aid="' +
    aid +
    '" data-critid="' +
    crit.id +
    '" aria-label="' +
    MC.esc((has ? 'Edit the comment on ' : 'Comment on ') + name) +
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

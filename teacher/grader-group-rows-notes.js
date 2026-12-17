// @ts-check
/* grader-group-rows-notes.js — The comment boxes on a piece whose rows split, in the desktop grader (G3; teacher/
   grader-group-rows.js says what is drawn and why):
   - a row Graded Individually: a box for each member, on their sheet and page only (a criterion's line of their own,
     critOwn; a competency's comment), or a Single-Point rubric's Work On and Went Beyond for each member; and under
     a member, any other comment they already hold on the row (one given to the group before the row was set to Each
     Student, say), so it can be read, changed or cleared;
   - a member apart on a group's row: their own comment there (the group's, copied before they went apart, stays
     theirs until changed or cleared), with any Went Beyond or line of their own under it;
   - a group's row drawn for another member than the lead (the lead is apart on it): the group's comment, or Work On
     and Went Beyond, written for a member with the group on it, so the copy carries it to the group.
   Every write goes through Grader. */
import { esc } from '../shared/html.js';

export const GraderRowNotes = (function () {
  'use strict';
  var W = /** @type {any} */ (window);

  // The words for each kind of box: a criterion's comment, Went Beyond, a line of a member's own, a competency's.
  /** @type {Record<string, string>} */
  var WORDS = { work: 'Comment', beyond: 'Went Beyond', tag: 'Comment' };

  /* What `sid` holds in a box of `kind` on row `rowId`: own (a criterion's line of their own), work (its comment),
     beyond (Went Beyond), tag (a competency's comment). '' for none. */
  /** @param {string} cid @param {FvAssessment} a @param {string} sid @param {string} rowId @param {string} kind */
  function noteOf(cid, a, sid, rowId, kind) {
    if (kind === 'tag') return getTagComment(cid, sid, a.id, rowId) || '';
    var crit = _rubricCriterionById(cid, a, rowId);
    if (!crit) return '';
    if (kind === 'work') return getRubricCriterionComment(cid, sid, a.id, crit) || '';
    if (kind === 'beyond') return getRubricCriterionBeyond(cid, sid, a.id, crit) || '';
    return getRubricCriterionOwn(cid, sid, a.id, crit) || '';
  }
  /* True when any of `members` holds a comment of any kind on `rowId` (its Comment chip shows it has one). */
  /** @param {string} cid @param {FvAssessment} a @param {string} rowId @param {string[]} members */
  function anyNote(cid, a, rowId, members) {
    var kinds = _rubricCriterionById(cid, a, rowId) ? ['own', 'work', 'beyond'] : ['tag'];
    return members.some(function (/** @type {string} */ m) {
      return kinds.some(function (k) {
        return !!noteOf(cid, a, m, rowId, k);
      });
    });
  }

  // html-safe: words and comments through esc; ids are ours
  /** @param {string} kind @param {string} sid @param {string} rowId @param {string} label @param {string} placeholder @param {string} text @param {string} cls */
  function _box(kind, sid, rowId, label, placeholder, text, cls) {
    return (
      '<textarea class="grdt-note gf-note' +
      (cls || '') +
      (text ? ' has-text' : '') +
      '" rows="1" data-gr-note="' +
      kind +
      '" data-sid="' +
      sid +
      '" data-row="' +
      esc(rowId) +
      '" aria-label="' +
      esc(label) +
      '"' +
      (placeholder ? ' placeholder="' + esc(placeholder) + '"' : '') +
      '>' +
      esc(text || '') +
      '</textarea>'
    );
  }
  /* Under a member's boxes: each other comment they hold on the row, labelled, the whole width. */
  // html-safe: built by _box; the labels through esc
  /** @param {string} cid @param {FvAssessment} a @param {string} rowId @param {FvStudent} st @param {string[]} kinds */
  function _othersHtml(cid, a, rowId, st, kinds) {
    return kinds
      .map(function (/** @type {string} */ kind) {
        var text = noteOf(cid, a, st.id, rowId, kind);
        if (!text) return '';
        var word = kind === 'own' ? displayNameFirst(st) + ' Only' : WORDS[kind];
        return (
          '<span class="gf-notes-was">' +
          esc(word) +
          '</span>' +
          _box(kind, st.id, rowId, word + ' for ' + displayNameWithLast(st), '', text, ' gf-note-wide')
        );
      })
      .join('');
  }

  /* A box of `kind` for each of `members`, on their sheet and student page only, and under it each comment of
     `others` they already hold on the row. */
  // html-safe: names through esc; boxes built by _box
  /** @param {string} cid @param {FvAssessment} a @param {string} rowId @param {string[]} members @param {string} kind @param {string[]} others */
  function _membersHtml(cid, a, rowId, members, kind, others) {
    var crit = _rubricCriterionById(cid, a, rowId);
    return (
      '<div class="gf-notes">' +
      members
        .map(function (/** @type {string} */ m) {
          var st = W.GraderGroupRows.student(cid, m);
          if (!st) return '';
          return (
            '<span class="gf-notes-name">' +
            esc(displayNameWithLast(st)) +
            '</span>' +
            _box(
              kind,
              m,
              rowId,
              'Comment on ' + W.GraderGroupRows.rowName(cid, a, rowId) + ' for ' + displayNameWithLast(st),
              'Only on ' + displayNameFirst(st) + '’s sheet and page',
              noteOf(cid, a, m, rowId, kind),
              '',
            ) +
            (crit ? _othersHtml(cid, a, rowId, st, others) : '')
          );
        })
        .join('') +
      '</div>'
    );
  }
  /* A row Graded Individually: a line of each member's own (critOwn), or a competency's comment. */
  /** @param {string} cid @param {FvAssessment} a @param {string} rowId @param {string[]} members */
  function eachHtml(cid, a, rowId, members) {
    var crit = _rubricCriterionById(cid, a, rowId);
    return _membersHtml(cid, a, rowId, members, crit ? 'own' : 'tag', ['work', 'beyond']);
  }
  /* The members apart on a group's row: their comment there (critNote; the group's, when they went apart, until it
     is changed or cleared), or a Single-Point rubric's Work On and Went Beyond. The copy skips them there. */
  /** @param {string} cid @param {FvAssessment} a @param {string} rowId @param {string[]} members */
  function apartHtml(cid, a, rowId, members) {
    var crit = _rubricCriterionById(cid, a, rowId);
    if (crit && W.GraderRowKinds.single(cid, a)) return singleHtml(cid, a, rowId, members);
    return _membersHtml(cid, a, rowId, members, crit ? 'work' : 'tag', ['beyond', 'own']);
  }

  /* Work On and Went Beyond in two columns, headed once; a line for each of `people` ({ sid, name, hint, st }). */
  // html-safe: names through esc; boxes built by _box
  /** @param {string} cid @param {FvAssessment} a @param {string} rowId @param {import('../types/strict/L1-16').GrPerson[]} people */
  function _singleHtml(cid, a, rowId, people) {
    return (
      '<div class="gf-notes is-single"><span aria-hidden="true"></span>' +
      '<span class="grsp-note-label is-work"><span class="grsp-dot" aria-hidden="true"></span>Work On</span>' +
      '<span class="grsp-note-label is-beyond"><span class="grsp-dot" aria-hidden="true"></span>Went Beyond</span>' +
      people
        .map(function (/** @type {import('../types/strict/L1-16').GrPerson} */ p) {
          return (
            '<span class="gf-notes-name">' +
            esc(p.name) +
            '</span>' +
            _box('work', p.sid, rowId, 'Work On for ' + p.name, p.hint, noteOf(cid, a, p.sid, rowId, 'work'), '') +
            _box(
              'beyond',
              p.sid,
              rowId,
              'Went Beyond for ' + p.name,
              p.hint,
              noteOf(cid, a, p.sid, rowId, 'beyond'),
              '',
            ) +
            (p.st ? _othersHtml(cid, a, rowId, p.st, ['own']) : '')
          );
        })
        .join('') +
      '</div>'
    );
  }
  /* A Single-Point rubric's row Graded Individually: Work On and Went Beyond for each member. */
  /** @param {string} cid @param {FvAssessment} a @param {string} rowId @param {string[]} members */
  function singleHtml(cid, a, rowId, members) {
    return _singleHtml(
      cid,
      a,
      rowId,
      /** @type {import('../types/strict/L1-16').GrPerson[]} */ (
        members
          .map(function (/** @type {string} */ m) {
            var st = W.GraderGroupRows.student(cid, m);
            return st
              ? {
                  sid: m,
                  st: st,
                  name: displayNameWithLast(st),
                  hint: 'Only on ' + displayNameFirst(st) + '’s sheet and page',
                }
              : null;
          })
          .filter(Boolean)
      ),
    );
  }

  /* A group's row drawn for `sid`, a member with the group on it (the lead is apart there): the group's comment, or
     a Single-Point rubric's Work On and Went Beyond, named for the group (`label`) and copied to it. */
  // html-safe: the label through esc; boxes built by _box
  /** @param {string} cid @param {FvAssessment} a @param {string} rowId @param {string} sid @param {string} label */
  function groupHtml(cid, a, rowId, sid, label) {
    if (W.GraderRowKinds.single(cid, a) && _rubricCriterionById(cid, a, rowId))
      return _singleHtml(cid, a, rowId, [{ sid: sid, st: null, name: label, hint: 'For all of ' + label }]);
    var kind = _rubricCriterionById(cid, a, rowId) ? 'work' : 'tag';
    var row = W.GraderGroupRows.rowName(cid, a, rowId);
    return (
      '<div class="gf-notes"><span class="gf-notes-name">' +
      esc(label) +
      '</span>' +
      _box(
        kind,
        sid,
        rowId,
        'Comment on ' + row + ' for ' + label,
        'Add a comment on ' + row,
        noteOf(cid, a, sid, rowId, kind),
        '',
      ) +
      '</div>'
    );
  }

  /* A box left: saved when it changed, through the Grader action for its kind. True when it was written. */
  /** @param {string} cid @param {FvAssessment} a @param {string} sid @param {string} rowId @param {string} kind @param {string} text */
  function saveNote(cid, a, sid, rowId, kind, text) {
    if (kind !== 'tag' && !_rubricCriterionById(cid, a, rowId)) return false;
    if (text === noteOf(cid, a, sid, rowId, kind).trim()) return false;
    if (kind === 'tag') Grader.setCompetencyComment(cid, sid, a.id, rowId, text);
    else if (kind === 'work') Grader.setCriterionComment(cid, sid, a.id, rowId, text);
    else if (kind === 'beyond') Grader.setWentBeyond(cid, sid, a.id, rowId, text);
    else Grader.setCriterionOwn(cid, sid, a.id, rowId, text);
    return true;
  }

  return {
    anyNote: anyNote,
    apartHtml: apartHtml,
    eachHtml: eachHtml,
    groupHtml: groupHtml,
    noteOf: noteOf,
    saveNote: saveNote,
    singleHtml: singleHtml,
  };
})();

window.GraderRowNotes = GraderRowNotes; // bridge until the classic files that read it import it

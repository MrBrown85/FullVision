// @ts-check
/* cm-pct-missing.js — Course Percentage's Missing Counts as 0 (docs/DECISIONS.md, "Missing Counts as 0").

   On (the default, today's math), work the teacher marks Missing counts as 0 in the course %. Off, it still
   reads Missing everywhere, but leaves the % alone, as work not marked yet does (calc.js getMissingCountsZero).
   It is held in Course Percentage's draft with Show the % As (CmPctEdit) and saved with Save. When it would
   change any student's course %, Save asks first and names how many; after the save, Undo puts it back. No
   grade is worked out here: calc.js does it, with the setting not yet saved (withMissingCountsZero). */
window.CmPctMissing = (function () {
  'use strict';

  var HINT_ON = 'Work you mark Missing counts as 0 in the % until it’s handed in.';
  var HINT_OFF = 'Work you mark Missing still shows as Missing, but leaves the % alone, as work not marked yet does.';

  // html-safe: fixed markup only. Laid out as Each Course Counts Equally's row: the words, then the switch.
  function html(cid, ed) {
    var zero = ed ? CmPctEdit.missingOf(cid) : getMissingCountsZero(cid);
    var value = ed
      ? '<span class="gpd-switch"><input type="checkbox" role="switch" id="cm-missing-zero" data-action="cmPtsMissing"' +
        ' aria-describedby="cm-missing-zero-hint"' +
        (zero ? ' checked' : '') +
        '><span class="gpd-switch-ui" aria-hidden="true"></span></span>'
      : '<span class="cm-rest-value" id="cm-missing-zero">' + (zero ? 'On' : 'Off') + '</span>';
    return (
      '<div class="cm-recent-limit cm-folder-count-row cm-missing-zero">' +
      '<span class="cm-recent-text">' +
      (ed
        ? '<label class="cm-label" for="cm-missing-zero">Missing Counts as 0</label>'
        : '<span class="cm-label">Missing Counts as 0</span>') +
      '<span class="cm-hint" id="cm-missing-zero-hint">' +
      (zero ? HINT_ON : HINT_OFF) +
      '</span></span>' +
      value +
      '</div>'
    );
  }

  /* What saving `zero` would do: how many students' course % as shown changes, out of how many, and whose
     letter changes. Nothing in a Proficiency class, which shows no %. */
  function effects(cid, zero) {
    var out = { pctMoves: 0, total: 0, letters: 0 };
    if (courseGradeMode(cid) === 'proficiency') return out;
    var students = getStudents(cid);
    function read(z) {
      return readAsOfTerm(cid, null, function () {
        return withMissingCountsZero(cid, z, function () {
          return students.map(function (s) {
            var l = getCourseLetterData(cid, s.id);
            return { letter: (l && l.S) || '', pct: formatCoursePercent(cid, l ? l.R : null) };
          });
        });
      });
    }
    var a = read(getMissingCountsZero(cid));
    var b = read(zero);
    out.total = students.length;
    students.forEach(function (s, i) {
      if (a[i].pct !== b[i].pct) out.pctMoves++;
      if (a[i].letter !== b[i].letter) out.letters++;
    });
    return out;
  }

  function message(cid, zero, fx) {
    var ended = CmPtsEdit.host().endedTerm(cid);
    return [
      zero
        ? 'Work marked Missing will count as 0 in the course %.'
        : 'Work marked Missing will no longer count in the course %.',
      'This changes the course % for ' + fx.pctMoves + ' of your ' + fx.total + ' students.',
      fx.letters ? (fx.letters === 1 ? '1 student gets' : fx.letters + ' students get') + ' a new letter grade.' : '',
      ended
        ? 'This changes every term, including ' +
          (ended.label || 'Term ' + ended.ordinal) +
          ', which has already ended. Report cards printed before today won’t match.'
        : '',
      'Marks you’ve already copied into MyEd won’t change there.',
    ]
      .filter(Boolean)
      .join(' ');
  }

  // Asked first only when a course % moves; Cancel saves nothing and keeps the edit open.
  function ask(cid, zero, go) {
    var fx = effects(cid, zero);
    if (!fx.pctMoves) return go();
    showConfirm('Change the Course %?', message(cid, zero, fx), 'Save', 'primary', go, 'Cancel');
  }

  function write(cid, zero) {
    var cc = getCourseConfig(cid);
    cc.missingCountsZero = zero;
    saveCourseConfig(cid, cc);
    if (typeof clearProfCache === 'function') clearProfCache();
  }

  /* Undo puts the setting back only while it is still what this Save wrote: a change from another device
     since is never put back over. */
  function offerUndo(cid, was) {
    var wrote = !was;
    showUndoToast(wrote ? 'Missing counts as 0' : 'Missing no longer counts', function () {
      if (getMissingCountsZero(cid) !== wrote) return;
      write(cid, was);
      CmPtsEdit.host().render();
    });
  }

  return { html: html, effects: effects, ask: ask, write: write, offerUndo: offerUndo };
})();

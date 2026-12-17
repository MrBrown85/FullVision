// @ts-check
/* assign-inputs.js — Assignments: input, change, focus and blur handlers. Moved from teacher/page-assignments.js
   on 2026-11-26 with scripts/split/cut.mjs, as text, unchanged. PageAssignments hands
   over what this file uses through configure(). It loads before page-assignments.js. */
import { CritComment } from './crit-comment.js';

export const AssignInputs = (function () {
  'use strict';

  /* Handed over by PageAssignments (configure). */
  var /** @type {import('../types/strict/L2-22').InputsHandover['_copyFromChanged']} */ _copyFromChanged,
    /** @type {import('../types/strict/L2-22').InputsHandover['_formResFiles']} */ _formResFiles,
    /** @type {import('../types/strict/L2-22').InputsHandover['_hideChipTip']} */ _hideChipTip,
    /** @type {import('../types/strict/L2-22').InputsHandover['_setFormWorkUntil']} */ _setFormWorkUntil,
    /** @type {import('../types/strict/L2-22').InputsHandover['_setModuleDraggable']} */ _setModuleDraggable,
    /** @type {import('../types/strict/L2-22').InputsHandover['_showChipTip']} */ _showChipTip,
    /** @type {import('../types/strict/L2-22').InputsHandover['_syncCodes']} */ _syncCodes,
    /** @type {import('../types/strict/L2-22').InputsHandover['_tickGroup']} */ _tickGroup,
    /** @type {import('../types/strict/L2-22').InputsHandover['autoSetDueDate']} */ autoSetDueDate,
    /** @type {import('../types/strict/L2-22').InputsHandover['onRubricSelect']} */ onRubricSelect,
    /** @type {import('../types/strict/L2-22').InputsHandover['onTagChange']} */ onTagChange,
    /** @type {import('../types/strict/L2-22').InputsHandover['pageState']} */ pageState,
    /** @type {import('../types/strict/L2-22').InputsHandover['setAssessSearch']} */ setAssessSearch,
    /** @type {import('../types/strict/L2-22').InputsHandover['updateModuleName']} */ updateModuleName,
    /** @type {import('../types/strict/L2-22').InputsHandover['_attachWorkFiles']} */ _attachWorkFiles,
    /** @type {import('../types/strict/L2-22').InputsHandover['_commitDibelsField']} */ _commitDibelsField,
    /** @type {import('../types/strict/L2-22').InputsHandover['_graderAid']} */ _graderAid,
    /** @type {import('../types/strict/L2-22').InputsHandover['_graderCommitPoints']} */ _graderCommitPoints,
    /** @type {import('../types/strict/L2-22').InputsHandover['_graderCriterion']} */ _graderCriterion,
    /** @type {import('../types/strict/L2-22').InputsHandover['_queueOverallComment']} */ _queueOverallComment,
    /** @type {import('../types/strict/L2-22').InputsHandover['_saveOverallComment']} */ _saveOverallComment,
    /** @type {import('../types/strict/L2-22').InputsHandover['collabToggleStudent']} */ collabToggleStudent,
    /** @type {import('../types/strict/L2-22').InputsHandover['commitPointsScore']} */ commitPointsScore,
    /** @type {import('../types/strict/L2-22').InputsHandover['getRubricCriterion']} */ getRubricCriterion,
    /** @type {import('../types/strict/L2-22').InputsHandover['livePointsUpdate']} */ livePointsUpdate,
    /** @type {import('../types/strict/L2-22').InputsHandover['switchCourse']} */ switchCourse;
  /** @param {import('../types/strict/L2-22').InputsHandover} h */
  function configure(h) {
    if ('_copyFromChanged' in h) _copyFromChanged = h._copyFromChanged;
    if ('_formResFiles' in h) _formResFiles = h._formResFiles;
    if ('_hideChipTip' in h) _hideChipTip = h._hideChipTip;
    if ('_setFormWorkUntil' in h) _setFormWorkUntil = h._setFormWorkUntil;
    if ('_setModuleDraggable' in h) _setModuleDraggable = h._setModuleDraggable;
    if ('_showChipTip' in h) _showChipTip = h._showChipTip;
    if ('_syncCodes' in h) _syncCodes = h._syncCodes;
    if ('_tickGroup' in h) _tickGroup = h._tickGroup;
    if ('autoSetDueDate' in h) autoSetDueDate = h.autoSetDueDate;
    if ('onRubricSelect' in h) onRubricSelect = h.onRubricSelect;
    if ('onTagChange' in h) onTagChange = h.onTagChange;
    if ('pageState' in h) pageState = h.pageState;
    if ('setAssessSearch' in h) setAssessSearch = h.setAssessSearch;
    if ('updateModuleName' in h) updateModuleName = h.updateModuleName;
    if ('_attachWorkFiles' in h) _attachWorkFiles = h._attachWorkFiles;
    if ('_commitDibelsField' in h) _commitDibelsField = h._commitDibelsField;
    if ('_graderAid' in h) _graderAid = h._graderAid;
    if ('_graderCommitPoints' in h) _graderCommitPoints = h._graderCommitPoints;
    if ('_graderCriterion' in h) _graderCriterion = h._graderCriterion;
    if ('_queueOverallComment' in h) _queueOverallComment = h._queueOverallComment;
    if ('_saveOverallComment' in h) _saveOverallComment = h._saveOverallComment;
    if ('collabToggleStudent' in h) collabToggleStudent = h.collabToggleStudent;
    if ('commitPointsScore' in h) commitPointsScore = h.commitPointsScore;
    if ('getRubricCriterion' in h) getRubricCriterion = h.getRubricCriterion;
    if ('livePointsUpdate' in h) livePointsUpdate = h.livePointsUpdate;
    if ('switchCourse' in h) switchCourse = h.switchCourse;
  }

  /* An Overall Comment box was typed in (`save` queues it) or left (`save` writes it). A piece with a rubric and a
     competency outside it draws two blocks a student, each with a box for the one comment: the student's other
     boxes on the card take what this one holds, so none is left with old text to save over the comment when it
     is left. Never the box the teacher is in. */
  /** @param {AssignDataTextarea} box @param {(box: AssignDataTextarea) => void} save */
  function _overallCommentChanged(box, save) {
    save(box);
    const card = box.closest('.assess-card');
    if (!card) return;
    card.querySelectorAll('.rsg-overall-comment').forEach(function (el) {
      const twin = /** @type {HTMLTextAreaElement} */ (el);
      if (twin === box || twin === document.activeElement) return;
      if (twin.dataset.sid !== box.dataset.sid || twin.dataset.aid !== box.dataset.aid) return;
      twin.value = box.value;
      twin.classList.toggle('has-text', !!box.value.trim());
    });
  }

  /* ── Input/change/blur handler ──────────────────────────── */
  /** @param {FvDomEvent<Event> & { target: import('../types/strict/L2-22').InputsTarget }} e */
  function _handleInput(e) {
    var el = e.target;
    // The box grows with the name where field-sizing isn't supported.
    if (el.dataset.actionBlur === 'moduleName') {
      el.size = Math.max(4, el.value.length);
      return;
    }
    if (el.dataset.actionInput === 'assessSearch') {
      setAssessSearch(el.value);
      return;
    }
    // T-UI-09 · live weight mutation (mark dirty, no re-render — weight shows up
    // in the input itself, so the input's own value stays in sync).
    if (el.dataset.actionInput === 'rsgOverallComment') {
      _overallCommentChanged(el, _queueOverallComment);
      return;
    }
    if (el.dataset.actionInput === 'critCommentInput' || el.dataset.actionInput === 'critOwnInput') {
      CritComment.input(el);
      return;
    }
    // Points input live update
    if (el.classList.contains('gb-pts-input')) {
      livePointsUpdate(el);
      return;
    }
  }

  /** @param {FvDomEvent<Event> & { target: import('../types/strict/L2-22').InputsTarget }} e */
  function _handleChange(e) {
    var el = e.target;
    if (el.dataset.action === 'assessSwitchCourse') {
      switchCourse(el.value);
      return;
    }
    if (el.dataset.actionChange === 'onRubricSelect') {
      onRubricSelect(el.value);
      return;
    }
    if (el.dataset.actionChange === 'afResFiles') {
      _formResFiles(el);
      return;
    }
    if (el.dataset.actionChange === 'attachWorkFile') {
      _attachWorkFiles(el);
      return;
    }
    if (el.dataset.actionChange === 'setFormWorkUntil') {
      _setFormWorkUntil(el);
      return;
    }
    if (el.dataset.actionChange === 'autoSetDueDate') {
      autoSetDueDate();
      return;
    }
    if (el.dataset.actionChange === 'copyFrom') {
      _copyFromChanged(el.value);
      return;
    }
    if (el.dataset.actionChange === 'tickGroup') {
      _tickGroup(el);
      return;
    }
    if (el.dataset.actionChange === 'tagCheckbox') {
      onTagChange(el, el.dataset.section);
      _syncCodes();
      return;
    }
    if (el.dataset.actionChange === 'collabToggleStudent') {
      collabToggleStudent(el.dataset.sid, el.checked);
      return;
    }
    if (el.dataset.actionChange === 'copyTargetsChanged') {
      if (window.AssessmentCopy) AssessmentCopy.onTargetsChanged();
      return;
    }
  }

  /** @param {FvDomEvent<FocusEvent> & { target: import('../types/strict/L2-22').InputsTarget }} e */
  function _handleFocus(e) {
    var el = e.target;
    if (e.type === 'focus' && el && el.dataset && el.dataset.chipTip) _showChipTip(el);
    // A grader box keeps the student on the page when the teacher goes into it (_boxStudent).
    if (e.type === 'focus' && el && el.dataset && /^grader/.test(el.dataset.actionBlur || ''))
      _boxFor.set(el, pageState.focusStudentId);
    if (el && el.dataset && el.dataset.actionBlur === 'moduleName') _setModuleDraggable(el, false);
  }

  /* The student a grader box saves for: the one on the page when the teacher went into it, not the one
     there when its blur runs. Drawing the next student takes the box away, and Chrome blurs it then, after
     the page has moved on: the box's points went to the next student (Nov 26, 2026). A student who has
     since left the class list under that id (a new student given their server id) is the page's student.
     Kept off the markup, which stays as it was drawn. */
  var /** @type {WeakMap<HTMLElement, string | null>} */ _boxFor = new WeakMap();
  /** @param {HTMLElement} el */
  function _boxStudent(el) {
    var sid = _boxFor.get(el);
    var listed = getStudents(pageState.activeCourse).some(function (/** @type {FvStudent} */ s) {
      return s.id === sid;
    });
    return listed ? sid : pageState.focusStudentId;
  }

  /** @param {FvDomEvent<FocusEvent> & { target: import('../types/strict/L2-22').InputsTarget }} e */
  function _handleBlur(e) {
    var el = e.target;
    if (el === pageState._chipTipSource) _hideChipTip();
    if (el.dataset.actionBlur === 'moduleName') {
      // An empty name is not saved, so the box shows the saved one again.
      var saved = updateModuleName(el.dataset.moduleid, el.value);
      el.value = saved;
      el.title = saved;
      el.size = Math.max(4, saved.length);
      el.scrollLeft = 0;
      _setModuleDraggable(el, true);
      return;
    }
    if (el.dataset.actionBlur === 'graderPoints') {
      _graderCommitPoints(
        el,
        /** @type {HTMLElement | null} */ (e.relatedTarget),
        /** @type {string} */ (_boxStudent(el)),
      );
      return;
    }
    if (el.dataset.actionBlur === 'graderCritNote') {
      var noteAid = _graderAid(el);
      var noteSid = _boxStudent(el);
      var text = el.value.trim();
      if (!noteAid || !noteSid) return;
      var noteCrit = _graderCriterion(noteAid, el.dataset.critid);
      if (text !== getRubricCriterionComment(pageState.activeCourse, noteSid, noteAid, noteCrit))
        Grader.setCriterionComment(pageState.activeCourse, noteSid, noteAid, el.dataset.critid, text);
      el.classList.toggle('has-text', !!text);
      return;
    }
    if (el.dataset.actionBlur === 'dibelsField') {
      if (el.isConnected) _commitDibelsField(el);
      return;
    }
    if (el.dataset.actionBlur === 'rsgOverallComment') {
      CritComment.flowBlur(el);
      _overallCommentChanged(el, _saveOverallComment);
      return;
    }
    if (el.dataset.actionBlur === 'critCommentBlur') {
      CritComment.save();
      return;
    }
    if (el.dataset.actionBlur === 'rsgWorkOn' || el.dataset.actionBlur === 'rsgBeyond') {
      var spCrit = getRubricCriterion(el.dataset.aid, el.dataset.critid);
      if (!spCrit || !el.isConnected) return;
      var spText = el.value.trim();
      var beyond = el.dataset.actionBlur === 'rsgBeyond';
      var spSaved = beyond
        ? getRubricCriterionBeyond(pageState.activeCourse, el.dataset.sid, el.dataset.aid, spCrit)
        : getRubricCriterionComment(pageState.activeCourse, el.dataset.sid, el.dataset.aid, spCrit);
      if (spText === spSaved) return;
      if (beyond)
        Grader.setWentBeyond(pageState.activeCourse, el.dataset.sid, el.dataset.aid, el.dataset.critid, spText);
      else
        Grader.setCriterionComment(pageState.activeCourse, el.dataset.sid, el.dataset.aid, el.dataset.critid, spText);
      return;
    }
    if (el.dataset.actionBlur === 'graderCritBeyond') {
      var beyondAid = _graderAid(el);
      var beyondSid = _boxStudent(el);
      var beyondText = el.value.trim();
      if (!beyondAid || !beyondSid) return;
      var beyondCrit = _graderCriterion(beyondAid, el.dataset.critid);
      if (beyondText !== getRubricCriterionBeyond(pageState.activeCourse, beyondSid, beyondAid, beyondCrit))
        Grader.setWentBeyond(pageState.activeCourse, beyondSid, beyondAid, el.dataset.critid, beyondText);
      el.classList.toggle('has-text', !!beyondText);
      return;
    }
    if (el.dataset.actionBlur === 'graderTagNote') {
      var tagAid = _graderAid(el);
      var tagSid = _boxStudent(el);
      var tagText = el.value.trim();
      if (!tagAid || !tagSid) return;
      if (tagText !== getTagComment(pageState.activeCourse, tagSid, tagAid, el.dataset.tag))
        Grader.setCompetencyComment(pageState.activeCourse, tagSid, tagAid, el.dataset.tag, tagText);
      el.classList.toggle('has-text', !!tagText);
      return;
    }
    // Points input commit on blur. A re-render that removes the input also
    // blurs it; that is not the teacher leaving the field.
    if (el.classList.contains('gb-pts-input')) {
      if (!el.isConnected) return;
      commitPointsScore(el);
      return;
    }
  }

  return {
    configure: configure,
    _handleBlur: _handleBlur,
    _handleChange: _handleChange,
    _handleFocus: _handleFocus,
    _handleInput: _handleInput,
  };
})();

window.AssignInputs = AssignInputs; // bridge until the classic files that read it import it

// @ts-check
/* students-list.js — Mobile students list rendering helpers */
import { readAssessments } from '../data-api/assessments.ts';
import { readLevelNames } from '../data-api/classColumns.ts';
import { readCellShown } from '../data-api/grades.ts';
import { type ClassId, toClassId } from '../data-api/ids.ts';
import { lookForOldPhotos, readOldPhotos } from '../data-api/oldPhotos.ts';
import { readOverall } from '../data-api/overall.ts';
import { readStudents, type Student } from '../data-api/students.ts';
import { initialsOf } from './student-card.ts';

export const MStudentsList = (function () {
  'use strict';

  const MC = window.MComponents;

  // The grade beside each name, as the class is set to grade: level out of 4, letter and %, or both.
  // html-safe: the grade goes through MC.esc
  function _gradeBadgesHtml(classId: ClassId, st: Student) {
    const grades = readOverall(classId, st.id).grades;
    if (!grades.length) return '<div class="m-prof-badge" style="background:' + MC.profBg(0) + '">—</div>';
    return grades
      .map(function (grade) {
        // The letter and %, which takes a wider badge: "B 78%".
        const isLetter = /%$/.test(grade.text) || !readLevelNames(classId).length;
        return (
          '<div class="m-prof-badge' +
          (isLetter ? ' m-grade-pill' : '') +
          '" style="background:' +
          MC.profBg(grade.level) +
          '">' +
          MC.esc(grade.text) +
          '</div>'
        );
      })
      .join('');
  }

  // Every name the student goes by: legal first and last, and the preferred name, as a MyEd roster search does.
  function _searchText(st: Student) {
    const preferred = st.shortName === (st.firstName || st.lastName) ? '' : st.shortName;
    const legal = (st.firstName + ' ' + st.lastName).trim();
    return [st.firstName, st.lastName, preferred, legal, st.name].filter(Boolean).join(' ').toLowerCase();
  }

  // `action` is what a tap does: open the profile (default) or, in the
  // All Students sheet, jump to that student's card.
  function buildCells(
    students: readonly Student[],
    classId: ClassId,
    renderBadges: (st: Student) => string,
    action: string,
  ) {
    action = action || 'm-student-detail';
    let html = '';
    const pieces = readAssessments(classId);
    students.forEach(function (st) {
      const badges = renderBadges(st);

      // Missing work says so in words under the name; an unexplained red
      // dot on the avatar told the teacher nothing.
      const missingN = pieces.filter(function (a) {
        return readCellShown(classId, st.id, a.id).kind === 'missing';
      }).length;
      let subtitle: string[] | string = [];
      if (st.pronouns) subtitle.push(MC.esc(st.pronouns));
      if (missingN) subtitle.push('<span class="m-cell-missing">' + missingN + ' missing</span>');
      subtitle = subtitle.join(' \u00b7 ');

      html +=
        '<div class="m-cell" role="button" tabindex="0" data-action="' +
        action +
        '" data-sid="' +
        st.id +
        '" data-search="' +
        MC.esc(_searchText(st)) +
        '">' +
        '<div class="m-cell-avatar" style="background:' +
        MC.avatarColor(st.id) +
        '">' +
        MC.esc(initialsOf(st)) +
        '</div>' +
        '<div class="m-cell-body">' +
        // A long name is cut, never the IEP, MOD or ELL badge after it.
        '<div class="m-cell-title m-student-title"><span class="m-student-title-name">' +
        MC.esc(st.name) +
        '</span>' +
        badges +
        '</div>' +
        (subtitle ? '<div class="m-cell-subtitle">' + subtitle + '</div>' : '') +
        '</div>' +
        '<div class="m-cell-accessory">' +
        _gradeBadgesHtml(classId, st) +
        MC.ICONS.chevronRight +
        '</div></div>';
    });
    return html;
  }

  /* A line for each class whose photos go soon (data-api/oldPhotos.ts), at most three, with a button that opens it. They
     are asked for once, and fill in when they come. */
  const MOST_CLASSES = 3;
  // html-safe: the words and the ids go through MC.esc
  function _oldPhotosHtml(classId: ClassId) {
    const all = readOldPhotos(classId);
    const more = all.length - MOST_CLASSES;
    return (
      all
        .slice(0, MOST_CLASSES)
        .map(function (going) {
          return (
            '<div class="photo-expiry-line" data-cid="' +
            MC.esc(going.classId) +
            '"><p class="photo-expiry-text">' +
            MC.esc(going.words) +
            '</p><button type="button" class="m-photo-expiry-btn" data-action="m-photo-expiry-open" data-cid="' +
            MC.esc(going.classId) +
            '">Open Class</button></div>'
          );
        })
        .join('') +
      (more > 0
        ? '<p class="photo-expiry-more">And ' + more + ' more ' + (more === 1 ? 'class' : 'classes') + '.</p>'
        : '')
    );
  }
  function _oldPhotosBox(classId: ClassId) {
    lookForOldPhotos().then(function () {
      document.querySelectorAll('.photo-expiry[data-where="phone"]').forEach(function (box) {
        // html-safe: _oldPhotosHtml escapes every name and id
        box.innerHTML = _oldPhotosHtml(classId);
      });
    });
    return '<div class="photo-expiry" data-where="phone">' + _oldPhotosHtml(classId) + '</div>';
  }

  // Students screen: the card stack only. The list, with search, opens as a
  // sheet from the name at the top of a card (renderAllStudentsSheet): the one
  // way to it, since Nov 25 (there was an All Students button under the stack too).
  function renderList(cid: string) {
    const classId = cid ? toClassId(cid) : null; // a teacher with no class yet has none
    const students = classId ? readStudents(classId, 'lastName') : [];

    const nav = MC.tabBar(cid, {
      id: 'students-list',
      rightHTML: '<button class="m-nav-bar-action" data-action="m-sort" title="Sort">' + MC.ICONS.sort + '</button>',
    });

    let body;
    if (!students.length) {
      body =
        '<div class="m-empty"><div class="m-empty-title">No Students</div><div class="m-empty-subtitle">Add students on the desktop app</div></div>';
    } else {
      body = '<div class="m-card-stack" id="m-student-card-stack"></div>';
    }

    // Photos in a class about to go a year unopened: rarely anything.
    return (
      '<div class="m-screen" id="m-screen-students-list">' +
      nav +
      '<div class="m-screen-content' +
      (students.length ? ' m-cards-mode' : '') +
      '">' +
      (classId ? _oldPhotosBox(classId) : '') +
      body +
      '</div></div>'
    );
  }

  function renderAllStudentsSheet(opts: {
    cid: string;
    students: readonly Student[];
    renderBadges: (st: Student) => string;
  }) {
    return (
      '<div class="m-sheet-title">All Students</div>' +
      '<div class="m-search-wrap m-search-wrap-sheet"><input class="m-search-input" type="search" placeholder="Search students..." data-action="m-student-search" autocomplete="off"></div>' +
      '<div class="m-list m-list-sheet" id="m-student-list">' +
      buildCells(opts.students, toClassId(opts.cid), opts.renderBadges, 'm-jump-student') +
      '</div>'
    );
  }

  return {
    renderList: renderList,
    renderAllStudentsSheet: renderAllStudentsSheet,
  };
})();

window.MStudentsList = MStudentsList; // bridge until the classic files that read it import it

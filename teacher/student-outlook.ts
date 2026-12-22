// @ts-check
/* ── student-outlook.js — the Gradebook's card on a student's name ──
   What it says is worked out in shared/student-card.ts, which the student page
   (Overview and Grades tabs, teacher/page-student.js) and the new FullVision
   read too. This file draws it. Text goes into HTML through esc. */
import { esc } from '../shared/html.ts';
import { studentCard, studentOutlook } from '../shared/student-card.ts';

export const StudentOutlook = (function () {
  'use strict';

  var LINE = { w: 104, h: 34, pad: 4 }; // the card's line of the grade, in px
  type Card = ReturnType<typeof studentCard>;

  function _color(level: number) {
    return PROF_COLORS[level] || PROF_COLORS[0];
  }

  // "5% Since Oct 26" under the grade, pointing up or down.
  function _moveHtml(move: Card['move']) {
    if (!move) return '';
    return (
      '<div class="gb-card-move ' +
      (move.isUp ? 'is-up' : 'is-down') +
      '"><svg aria-hidden="true" width="9" height="8" viewBox="0 0 9 8"><path d="' +
      (move.isUp ? 'M4.5 0L9 8H0z' : 'M4.5 8L0 0h9z') +
      '" fill="currentColor"/></svg><span>' +
      esc(move.text) +
      '</span></div>'
    );
  }

  // The grade over the year as a small line, ending in a dot.
  function _lineHtml(line: Card['line'], color: string) {
    if (!line.length) return '';
    var tenth = function (px: number) {
      return Math.round(px * 10) / 10;
    };
    var xy = line.map(function (p) {
      return [
        tenth(LINE.pad + p.across * (LINE.w - 2 * LINE.pad)),
        tenth(LINE.h - LINE.pad - p.up * (LINE.h - 2 * LINE.pad)),
      ];
    });
    var end = xy[xy.length - 1];
    return (
      '<svg class="gb-card-line" role="img" aria-label="The grade over the year" width="' +
      LINE.w +
      '" height="' +
      LINE.h +
      '" viewBox="0 0 ' +
      LINE.w +
      ' ' +
      LINE.h +
      '"><polyline points="' +
      xy
        .map(function (q) {
          return q.join(',');
        })
        .join(' ') +
      '" fill="none" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" style="stroke:' +
      color +
      '"/><circle cx="' +
      end[0] +
      '" cy="' +
      end[1] +
      '" r="3" style="fill:' +
      color +
      '"/></svg>'
    );
  }

  /* The categories as the student page's Course Grade strip draws them: a
     bar a category, as wide as its share of the grade and filled to its
     grade in its level's colour, then a line a category with its share and
     its grade. */
  function _categoriesHtml(categories: Card['categories']) {
    if (!categories.length) return '';
    var bars = '';
    var rows = '';
    var label: string[] = [];
    categories.forEach(function (cat) {
      label.push(cat.name + ' ' + (cat.text || 'not yet graded') + ', ' + cat.weight + '% of the grade');
      bars +=
        '<div class="gb-card-seg" style="flex:' +
        cat.weight +
        ' 1 0"><div style="width:' +
        cat.fill +
        '%;background:' +
        _color(cat.level) +
        '"></div></div>';
      rows +=
        '<div class="gb-card-row gb-card-cat"><span class="gb-card-what">' +
        esc(cat.name) +
        '</span><small>' +
        esc(cat.weight + '%') +
        '</small><b style="color:' +
        (cat.text ? _color(cat.level) : 'var(--text-3)') +
        '">' +
        esc(cat.text || '—') +
        '</b></div>';
    });
    return '<div class="gb-card-cats" role="img" aria-label="' + esc(label.join('; ')) + '">' + bars + '</div>' + rows;
  }

  // Missing Work: a line a piece, with what handing it in adds, then the grade with all of it in.
  function _missingHtml(missing: Card['missing']) {
    if (!missing.pieces.length) return '';
    var hasGains = missing.pieces[0].gain !== null;
    var html =
      '<div class="gb-card-head"><span>Missing Work</span>' + (hasGains ? '<span>If Handed In</span>' : '') + '</div>';
    missing.pieces.forEach(function (a) {
      html +=
        '<div class="gb-card-row"><span class="gb-card-what">' +
        esc(a.title) +
        '</span><small>' +
        esc(a.day) +
        '</small>' +
        (hasGains ? '<b class="gb-card-gain">' + (a.gain ? '+' + a.gain + '%' : '') + '</b>' : '') +
        '</div>';
    });
    if (missing.more) html += '<div class="gb-card-more">' + missing.more + ' More</div>';
    if (missing.withAll)
      html +=
        '<div class="gb-card-total"><span>' +
        esc(missing.withAll.name) +
        '</span><b style="color:' +
        _color(missing.withAll.level) +
        '">' +
        esc(missing.withAll.text) +
        '</b></div>';
    return html;
  }

  /* Built when the card opens, not for every row. */
  // html-safe: names, titles, categories and grade text go through esc; levels and colours come from calc.js.
  function cardHtml(cid: string, student: FvStudent) {
    var card = studentCard(cid, student.id);
    var grade = card.grade;
    var color = grade.text ? _color(grade.level) : 'var(--text-3)';
    return (
      '<div class="gb-tip-name">' +
      esc(displayName(student)) +
      '</div><div class="gb-card-top"><div><div class="gb-tip-grade" style="color:' +
      color +
      '">' +
      (grade.text ? (grade.word ? grade.word + ' (' + esc(grade.text) + ')' : esc(grade.text)) : 'No Evidence') +
      '</div>' +
      _moveHtml(card.move) +
      '</div>' +
      _lineHtml(card.line, color) +
      '</div>' +
      _categoriesHtml(card.categories) +
      _missingHtml(card.missing)
    );
  }

  return { model: studentOutlook, cardHtml: cardHtml };
})();

window.StudentOutlook = StudentOutlook; // bridge until the classic files that read it import it

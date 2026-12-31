// @ts-check
/* report-one.js — One Report: a class's progress report as one list of parts.
   The teacher switches parts on and off and puts them in order; the parts
   flow down the page and on to the next, a table carrying on between its
   rows under "(continued)". It replaces the choice between the Quick
   Report and a built (Custom) report (Colin, 2026-11-12; docs/plans/
   one-report-build-plan.md, docs/DECISIONS.md "One Report").

   This file holds the model, the Setups, the readers that turn a class's
   Quick Report choices or built form into a model, and the layout. Every
   part is drawn by the code that draws it today: a block by
   ReportBlocks.renderReportBlock, the Assessments table, the Categories
   summary, the grade line and the Feedback Pages by GradeReport. The cells
   are placed by ReportSheets.pack. Nothing here computes a grade, and
   nothing a teacher leaves off the page changes one.

   The model, saved as reportConfig.one:
     { v, setup, parts: [key], feedback: { rubrics, comments, observations },
       options: { key: { option: value } }, lines: { key: n },
       removed: { key: [rowKey] }, titles: { key: text },
       wording: { key: {…} }, perStudent: { sid: { on, off, removed } } }
   parts is the print order of the parts that are on. A part's key is its
   block's id where a block draws it. removed.assessments and removed.fb
   hold assessment ids; a block's removed rows are the row's name as it
   prints. perStudent holds what was changed for one student only. */
import { commentSource } from './comment-source.ts';

export const ReportOne = (function () {
  'use strict';

  function S() {
    return window.ReportSheets;
  }
  function G() {
    return window.GradeReport;
  }
  function _clone(x: unknown) {
    return JSON.parse(JSON.stringify(x));
  }
  const _mode = (cid: string) => commentSource().course(cid).mode;

  /* Every part. label: its name in the panel, the heading it prints under
     where it prints one. own: drawn here from GradeReport's pieces, not by
     a block. fixed: options the block always gets in One Report. title: the
     heading it prints under when that is not the block's own. split: how
     the part is cut between pages ('gr' rows of the Assessments table,
     'table' rows of the block's one table, 'grades' Assignment Grades).
     rows: the selector of a row a teacher can remove and of its name. */
  const PARTS: Record<string, ROPartDef> = {
    header: { label: 'Letterhead', group: 0, locked: true },
    proficiency: {
      label: 'Proficiency',
      group: 1,
      fixed: { family: true },
      split: 'table',
      rows: {
        sel: 'table.report-prof tbody tr:not(.report-ct-group):not(.report-prof-overall)',
        name: '.report-ct-name',
      },
    },
    legend: { label: 'Proficiency Legend', group: 1, fixed: { descriptors: true }, notIn: ['letter'] },
    assessments: {
      label: 'Assessments',
      group: 1,
      own: true,
      split: 'gr',
      // One list of the student's work, with what Assignment Grades and
      // Missing Work printed folded in as choices (Colin, 2026-11-13: the
      // three overlapped). One List, One column is the table it has always
      // been.
      options: [
        { key: 'ungraded', label: 'Work Not Yet Assessed', def: true, showIf: { key: 'missingOnly', v: false } },
        { key: 'missingOnly', label: 'Only Missing Work', def: false },
        { key: 'numbers', label: 'Numbers', def: false, showIf: { key: 'organize', not: 'competency' } },
        { key: 'date', label: 'Date', def: true },
        { key: 'category', label: 'Category', def: true, showIf: { key: 'columns', v: 'one' } },
        // A Letter class's Score and Out Of; a Proficiency or Both class
        // always prints its Result.
        { key: 'score', label: 'Score', def: true, hideIn: ['proficiency', 'both'] },
        { key: 'percent', label: 'Percent', def: true, hideIn: ['proficiency'] },
        { key: 'word', label: 'Proficiency Word', def: false, hideIn: ['proficiency', 'both'] },
        { key: 'catGrade', label: 'Category Grades', def: true, showIf: { key: 'organize', v: 'category' } },
        {
          key: 'organize',
          label: 'Organize By',
          def: 'list',
          choices: [
            { v: 'list', label: 'One List' },
            { v: 'category', label: 'Category' },
            { v: 'month', label: 'Month' },
            { v: 'competency', label: 'Competency' },
          ],
        },
        {
          key: 'per',
          label: 'Per Competency',
          def: 5,
          choices: [3, 5, 8],
          showIf: { key: 'organize', v: 'competency' },
        },
        {
          key: 'order',
          label: 'Order',
          def: 'oldest',
          choices: [
            { v: 'oldest', label: 'Oldest First' },
            { v: 'newest', label: 'Newest First' },
          ],
        },
        {
          key: 'columns',
          label: 'Columns',
          def: 'one',
          choices: [
            { v: 'one', label: 'One' },
            { v: 'two', label: 'Two' },
          ],
        },
        {
          key: 'range',
          label: 'Range',
          def: 'all',
          choices: [
            { v: 'last10', label: 'Last 10' },
            { v: 'term', label: 'This Term' },
            { v: 'all', label: 'Year to Date' },
          ],
        },
      ],
    },
    'category-summary': { label: 'Categories', group: 1, own: true },
    'course-grade': {
      label: 'Overall Proficiency',
      labelIn: { letter: 'Course Grade', both: 'Course Grade' },
      group: 1,
      own: true,
    },
    'term-attendance': { label: 'Attendance', group: 1, half: true },
    progress: { label: 'Progress in One Area', group: 1 },
    'next-steps': { label: 'Next Steps', group: 2 },
    'teacher-narrative': { label: 'Teacher Comment', group: 2 },
    // The student's own words, or a blank form the student fills in. The
    // teacher never rates a Core Competency (Colin, 2026-11-12).
    'self-assessment': {
      label: 'Core Competency Self-Assessment',
      group: 2,
      title: 'Core Competency Self-Assessment',
      fixed: { strength: false },
      hide: ['strength', 'core'],
      options: [
        {
          key: 'blank',
          label: 'Print',
          def: false,
          choices: [
            { v: false, label: 'Student’s Words' },
            { v: true, label: 'Blank to Fill In' },
          ],
        },
      ],
    },
    'learner-dimensions': {
      label: 'Work Habits',
      group: 2,
      title: 'Work Habits',
      split: 'table',
      rows: { sel: 'table.report-habits-tbl tbody tr', name: '.report-habit-name' },
    },
    'student-reflection-learning': { label: 'Reflection: My Learning', group: 2, wording: true, split: 'table' },
    'student-reflection-habits': { label: 'Reflection: My Habits', group: 2, wording: true, split: 'table' },
    'text-block': { label: 'Your Own Text', group: 3 },
    // At the bottom of the last page, or after the part above it (report-response.js).
    'parent-response': {
      label: 'Parent / Guardian Response',
      group: 3,
      pinned: true,
      wording: true,
      options: window.ReportResponse.OPTIONS,
    },
  };
  const ORDER = Object.keys(PARTS);
  const PINNED = 'parent-response';
  const docks = window.ReportResponse.docks;
  const FEEDBACK: ROFeedback[] = [
    { key: 'fb-rubrics', opt: 'rubrics', label: 'Rubrics' },
    { key: 'fb-comments', opt: 'comments', label: 'Assessment Comments' },
    { key: 'fb-observations', opt: 'observations', label: 'Observations' },
  ];

  /* ── The model ──────────────────────────────────────────────── */

  /* A part the registry or the form engine knows. A block retired from the
     old palette is still a part of a report that was built with it. */
  function _def(key: string): ROPartDef | null {
    if (PARTS[key]) return PARTS[key];
    const b = S() && S().BLOCKS[key];
    return b ? { label: b.label, group: 1, legacy: true } : null;
  }

  /* Assignment Grades and Missing Work are the Assessments part now
     (Colin, 2026-11-13): a report saved with one has Assessments in its
     place, with the choices it had. Missing Work beside Assessments is
     already in the list (its Missing rows) and goes. */
  const FOLDED: Record<string, number> = { 'grade-table': 1, 'missing-work': 1 };
  function _fold(raw: RORaw) {
    const parts = Array.isArray(raw.parts) ? raw.parts.slice() : [];
    const per = (raw.perStudent && typeof raw.perStudent === 'object' ? raw.perStudent : {}) as Record<
      string,
      Partial<ROPer>
    >;
    const lists: string[][] = [parts];
    Object.keys(per).forEach(function (sid) {
      if (per[sid] && Array.isArray(per[sid].on)) lists.push(per[sid].on);
      if (per[sid] && Array.isArray(per[sid].off)) lists.push(per[sid].off);
    });
    const any = lists.some(function (l) {
      return l.some(function (k) {
        return FOLDED[k];
      });
    });
    if (!any) return raw;
    raw = _clone(raw);
    const options = (raw.options && typeof raw.options === 'object' ? raw.options : {}) as Record<
      string,
      Record<string, unknown>
    >;
    // Assignment Grades becomes the list where both are on (Missing Work's
    // rows are in it); Missing Work alone becomes Only Missing Work.
    const into =
      parts.indexOf('assessments') >= 0 ? null : parts.indexOf('grade-table') >= 0 ? 'grade-table' : 'missing-work';
    const out: string[] = [];
    parts.forEach(function (k) {
      if (!FOLDED[k]) return out.push(k);
      if (k !== into) return;
      out.push('assessments');
      const o: Record<string, unknown> = {};
      if (k === 'grade-table') {
        const g = options['grade-table'] || {};
        o.organize = g.organize === 'date' || g.organize == null ? 'month' : g.organize;
        ['order', 'columns', 'range', 'per'].forEach(function (x) {
          if (g[x] != null) o[x] = g[x];
        });
        if (o.order == null) o.order = 'newest';
        if (g.categoryGrade === false) o.catGrade = false;
        if (g.score === false) o.score = false;
        if (g.percent === false) o.percent = false;
        if (g.word === true) o.word = true;
      } else o.missingOnly = true;
      options.assessments = Object.assign(o, options.assessments || {});
    });
    raw.parts = out;
    delete options['grade-table'];
    delete options['missing-work'];
    raw.options = options;
    const swap = function (l: string[] | undefined) {
      const seen: Record<string, boolean> = {};
      return (l || [])
        .map(function (k) {
          return FOLDED[k] ? 'assessments' : k;
        })
        .filter(function (k) {
          if (seen[k]) return false;
          seen[k] = true;
          return true;
        });
    };
    Object.keys(raw.perStudent || {}).forEach(function (sid) {
      const p = (raw.perStudent as Record<string, { on?: string[]; off?: string[] }>)[sid];
      if (!p || typeof p !== 'object') return;
      p.on = swap(p.on);
      p.off = swap(p.off);
    });
    ['removed', 'titles', 'lines'].forEach(function (bag) {
      if ((raw as Loose<RORaw>)[bag] && typeof (raw as Loose<RORaw>)[bag] === 'object') {
        delete ((raw as Loose<RORaw>)[bag] as Record<string, unknown>)['grade-table'];
        delete ((raw as Loose<RORaw>)[bag] as Record<string, unknown>)['missing-work'];
      }
    });
    return raw;
  }

  function normalize(raw: RORaw | null): ROModel {
    raw = raw && typeof raw === 'object' ? raw : {};
    raw = _fold(raw);
    const seen: Record<string, boolean> = {};
    let parts = (Array.isArray(raw.parts) ? raw.parts : []).filter(function (k) {
      if (typeof k !== 'string' || seen[k] || !_def(k)) return false;
      seen[k] = true;
      return true;
    });
    // The letterhead is always on, and first.
    parts = ['header'].concat(
      parts.filter(function (k) {
        return k !== 'header';
      }),
    );
    const obj = function (x: unknown) {
      return x && typeof x === 'object' && !Array.isArray(x) ? _clone(x) : {};
    };
    const fb = obj(raw.feedback);
    const per = obj(raw.perStudent);
    Object.keys(per).forEach(function (sid) {
      const p = obj(per[sid]);
      per[sid] = {
        on: Array.isArray(p.on) ? p.on.filter(_def) : [],
        off: Array.isArray(p.off) ? p.off.filter(_def) : [],
        removed: obj(p.removed),
      };
      if (!per[sid].on.length && !per[sid].off.length && !Object.keys(per[sid].removed).length) delete per[sid];
    });
    return {
      v: 1,
      setup: typeof raw.setup === 'string' ? raw.setup : '',
      parts: parts,
      feedback: { rubrics: !!fb.rubrics, comments: !!fb.comments, observations: !!fb.observations },
      options: obj(raw.options),
      lines: obj(raw.lines),
      removed: obj(raw.removed),
      titles: obj(raw.titles),
      wording: obj(raw.wording),
      perStudent: per,
    };
  }

  /* A class's Quick Report choices (reportConfig.gradeReport) as a model. */
  function fromGrade(saved: GradeReportListOpts | null | undefined) {
    const o = G().options(saved);
    const parts = ['header', 'assessments'];
    if (o.summary) parts.push('category-summary');
    parts.push('course-grade');
    if (o.feedback && o.termComment) parts.push('teacher-narrative');
    return normalize({
      setup: 'grades',
      parts: parts,
      feedback: {
        rubrics: o.feedback && o.rubrics,
        comments: o.feedback && o.comments,
        observations: o.feedback && o.observations,
      },
      options: {
        header: { name: o.name },
        assessments: { ungraded: o.ungraded, numbers: o.numbers, order: o.order },
      },
    });
  }

  /* A built form (ReportSheets, v6) as a model: its blocks in the order
     they print, side by side, row by row, with their options, lines and
     the blocks left off one student. The form itself is not changed. */
  function fromForm(form: RsSaved | null | undefined) {
    const f = S().normalizeForm(form) as ROForm;
    let parts: string[] = [];
    const options: Record<string, Record<string, unknown>> = {};
    const lines: Record<string, number> = {};
    f.sides.forEach(function (sd) {
      sd.rows.forEach(function (row) {
        row.cells.forEach(function (c) {
          parts.push(c.block);
          const o = Object.assign({}, c.options || {});
          if (c.noEvidence) o.noEvidence = c.noEvidence;
          if (Object.keys(o).length) options[c.block] = o;
          if (c.lines != null) lines[c.block] = c.lines;
        });
      });
    });
    // The docked block prints last.
    if (f.pinned && parts.indexOf(f.pinned) >= 0) {
      parts = parts
        .filter(function (k) {
          return k !== f.pinned;
        })
        .concat([f.pinned]);
    }
    const per: Record<string, { off: string[] }> = {};
    Object.keys(f.perStudent || {}).forEach(function (sid) {
      const off = S().hiddenFor(f, sid);
      if (off.length) per[sid] = { off: off.slice() };
    });
    return normalize({ setup: f.id || '', parts: parts, options: options, lines: lines, perStudent: per });
  }

  function modelFor(reportConfig: RORc) {
    const rc = reportConfig || {};
    if (rc.one && typeof rc.one === 'object') return normalize(rc.one);
    if (rc.progressMode === 'build' && rc.form) return fromForm(rc.form);
    if (rc.progressMode !== 'grade' && rc.form && !rc.gradeReport) return fromForm(rc.form);
    return fromGrade(rc.gradeReport);
  }

  /* ── Reading the model ──────────────────────────────────────── */

  function _per(m: ROModel, sid: string): ROPer | null {
    return (sid && m.perStudent[sid]) || null;
  }
  function available(key: string, cid: string) {
    const d = _def(key);
    return !!d && !(d.notIn && d.notIn.indexOf(_mode(cid)) >= 0) && (!d.offered || d.offered(cid));
  }
  /* Is the part on: for the class, or with sid for that student. */
  function isOn(m: ROModel, key: string, sid?: string) {
    const fb = _fb(key);
    if (fb) return !!m.feedback[fb.opt];
    const p = _per(m, sid!);
    if (p && p.off.indexOf(key) >= 0) return false;
    if (p && p.on.indexOf(key) >= 0) return true;
    return m.parts.indexOf(key) >= 0;
  }
  function _fb(key: string) {
    return FEEDBACK.filter(function (f) {
      return f.key === key;
    })[0];
  }
  /* Where a part switched on goes: after the last part that comes before
     it in the registry's order. */
  function _insert(list: string[], key: string) {
    let idx = ORDER.indexOf(key);
    if (idx < 0) idx = ORDER.length;
    let at = 0;
    list.forEach(function (k, i) {
      const j = ORDER.indexOf(k);
      if (j >= 0 && j < idx) at = i + 1;
    });
    list.splice(at, 0, key);
  }
  /* The parts that print for the class or for one student, in order. The
     docked response is last; one that follows the part above it keeps its
     place. */
  function order(m: ROModel, sid?: string) {
    const p = _per(m, sid!);
    let list = m.parts.filter(function (k) {
      return !(p && p.off.indexOf(k) >= 0);
    });
    if (p)
      p.on.forEach(function (k) {
        if (list.indexOf(k) < 0) _insert(list, k);
      });
    if (docks(m) && list.indexOf(PINNED) >= 0)
      list = list
        .filter(function (k) {
          return k !== PINNED;
        })
        .concat([PINNED]);
    return list;
  }
  /* The parts not on the report, by group, for Add a Part. */
  function offParts(m: ROModel, cid: string, sid?: string) {
    const on = order(m, sid);
    return ORDER.filter(function (k) {
      return on.indexOf(k) < 0 && available(k, cid);
    });
  }
  function label(key: string, cid: string) {
    const fb = _fb(key);
    if (fb) return fb.label;
    const d = _def(key);
    if (!d) return key;
    return (d.labelIn && d.labelIn[_mode(cid)]) || d.label;
  }

  /* ── Changing the model (each returns a new model) ──────────── */

  return {
    FEEDBACK: FEEDBACK,
    modelFor: modelFor,
    available: available,
    isOn: isOn,
    order: order,
    offParts: offParts,
    label: label,
  };
})();

window.ReportOne = ReportOne; // bridge until the classic files that read it import it

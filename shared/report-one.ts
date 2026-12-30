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

  // old-app-only: start
  /* One Report is drawn in the set of scores Progress Reports use
     (teacher/report-scores.js): each function named here runs inside
     ReportScores.withReportScores every time it is called. */
  var _inReportScores = function <F extends (...a: never[]) => unknown>(fn: F): F {
    return ReportScores.scoped('progress', fn);
  };
  var partHtml = _inReportScores(partHtmlBare);
  var rowsOf = _inReportScores(rowsOfBare);
  var layoutStudent = _inReportScores(layoutStudentBare);
  // old-app-only: end

  function S() {
    return window.ReportSheets;
  }
  function G() {
    return window.GradeReport;
  }
  function _clone(x: unknown) {
    return JSON.parse(JSON.stringify(x));
  }
  const _mode = (cid: string) => commentSource()?.course(cid).mode ?? courseGradeMode(cid);

  var GROUPS = ['Top of the Page', 'Grades', 'Comments and Student Voice', 'For Home'];

  /* Every part. label: its name in the panel, the heading it prints under
     where it prints one. own: drawn here from GradeReport's pieces, not by
     a block. fixed: options the block always gets in One Report. title: the
     heading it prints under when that is not the block's own. split: how
     the part is cut between pages ('gr' rows of the Assessments table,
     'table' rows of the block's one table, 'grades' Assignment Grades).
     rows: the selector of a row a teacher can remove and of its name. */
  var PARTS: Record<string, ROPartDef> = {
    header: { label: 'Letterhead', group: 0, locked: true, options: window.ReportStudentPage.HEADER_OPTIONS },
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
    'student-page': window.ReportStudentPage.PART,
    // At the bottom of the last page, or after the part above it (report-response.js).
    'parent-response': {
      label: 'Parent / Guardian Response',
      group: 3,
      pinned: true,
      wording: true,
      options: window.ReportResponse.OPTIONS,
    },
  };
  var ORDER = Object.keys(PARTS);
  var PINNED = 'parent-response';
  var docks = window.ReportResponse.docks;
  var FEEDBACK: ROFeedback[] = [
    { key: 'fb-rubrics', opt: 'rubrics', label: 'Rubrics' },
    { key: 'fb-comments', opt: 'comments', label: 'Assessment Comments' },
    { key: 'fb-observations', opt: 'observations', label: 'Observations' },
  ];

  var SETUPS: ROSetup[] = [
    {
      id: 'grades',
      name: 'Grades',
      blurb: 'Assessments, categories and feedback pages',
      parts: ['header', 'assessments', 'category-summary', 'course-grade'],
      feedback: { rubrics: true, comments: true, observations: false },
    },
    {
      id: 'report-card',
      name: 'Report Card',
      blurb: 'Proficiency, comment, self-assessment, response',
      parts: [
        'header',
        'proficiency',
        'legend',
        'teacher-narrative',
        'self-assessment',
        'term-attendance',
        'assessments',
        'parent-response',
      ],
      feedback: { rubrics: true, comments: true, observations: false },
    },
    {
      id: 'interim-update',
      name: 'Interim Update',
      blurb: 'Proficiency, comment and attendance, one side',
      parts: ['header', 'proficiency', 'teacher-narrative', 'term-attendance', 'legend'],
      feedback: { rubrics: false, comments: false, observations: false },
    },
    {
      id: 'conference-pack',
      name: 'Conference Pack',
      blurb: 'Adds next steps and work habits',
      parts: [
        'header',
        'proficiency',
        'legend',
        'teacher-narrative',
        'self-assessment',
        'next-steps',
        'learner-dimensions',
        'assessments',
        'parent-response',
      ],
      feedback: { rubrics: true, comments: true, observations: false },
    },
  ];

  /* ── The model ──────────────────────────────────────────────── */

  /* A part the registry or the form engine knows. A block retired from the
     old palette is still a part of a report that was built with it. */
  function _def(key: string): ROPartDef | null {
    if (PARTS[key]) return PARTS[key];
    var b = S() && S().BLOCKS[key];
    return b ? { label: b.label, group: 1, legacy: true } : null;
  }
  function _blockOf(key: string) {
    var d = _def(key);
    return d && !d.own && S().BLOCKS[key] ? S().BLOCKS[key] : null;
  }

  /* Assignment Grades and Missing Work are the Assessments part now
     (Colin, 2026-11-13): a report saved with one has Assessments in its
     place, with the choices it had. Missing Work beside Assessments is
     already in the list (its Missing rows) and goes. */
  var FOLDED: Record<string, number> = { 'grade-table': 1, 'missing-work': 1 };
  function _fold(raw: RORaw) {
    var parts = Array.isArray(raw.parts) ? raw.parts.slice() : [];
    var per = (raw.perStudent && typeof raw.perStudent === 'object' ? raw.perStudent : {}) as Record<
      string,
      Partial<ROPer>
    >;
    var lists: string[][] = [parts];
    Object.keys(per).forEach(function (sid) {
      if (per[sid] && Array.isArray(per[sid].on)) lists.push(per[sid].on);
      if (per[sid] && Array.isArray(per[sid].off)) lists.push(per[sid].off);
    });
    var any = lists.some(function (l) {
      return l.some(function (k) {
        return FOLDED[k];
      });
    });
    if (!any) return raw;
    raw = _clone(raw);
    var options = (raw.options && typeof raw.options === 'object' ? raw.options : {}) as Record<
      string,
      Record<string, unknown>
    >;
    // Assignment Grades becomes the list where both are on (Missing Work's
    // rows are in it); Missing Work alone becomes Only Missing Work.
    var into =
      parts.indexOf('assessments') >= 0 ? null : parts.indexOf('grade-table') >= 0 ? 'grade-table' : 'missing-work';
    var out: string[] = [];
    parts.forEach(function (k) {
      if (!FOLDED[k]) return out.push(k);
      if (k !== into) return;
      out.push('assessments');
      var o: Record<string, unknown> = {};
      if (k === 'grade-table') {
        var g = options['grade-table'] || {};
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
    var swap = function (l: string[] | undefined) {
      var seen: Record<string, boolean> = {};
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
      var p = (raw.perStudent as Record<string, { on?: string[]; off?: string[] }>)[sid];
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
    var seen: Record<string, boolean> = {};
    var parts = (Array.isArray(raw.parts) ? raw.parts : []).filter(function (k) {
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
    var obj = function (x: unknown) {
      return x && typeof x === 'object' && !Array.isArray(x) ? _clone(x) : {};
    };
    var fb = obj(raw.feedback);
    var per = obj(raw.perStudent);
    Object.keys(per).forEach(function (sid) {
      var p = obj(per[sid]);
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

  function setup(id: string) {
    return SETUPS.filter(function (s) {
      return s.id === id;
    })[0];
  }
  function fromSetup(id: string) {
    var s = setup(id) || setup('report-card');
    return normalize({ setup: s.id, parts: s.parts, feedback: s.feedback });
  }

  /* A class's Quick Report choices (reportConfig.gradeReport) as a model. */
  function fromGrade(saved: GradeReportListOpts | null | undefined) {
    var o = G().options(saved);
    var parts = ['header', 'assessments'];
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
    var f = S().normalizeForm(form) as ROForm;
    var parts: string[] = [];
    var options: Record<string, Record<string, unknown>> = {};
    var lines: Record<string, number> = {};
    f.sides.forEach(function (sd) {
      sd.rows.forEach(function (row) {
        row.cells.forEach(function (c) {
          parts.push(c.block);
          var o = Object.assign({}, c.options || {});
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
    var per: Record<string, { off: string[] }> = {};
    Object.keys(f.perStudent || {}).forEach(function (sid) {
      var off = S().hiddenFor(f, sid);
      if (off.length) per[sid] = { off: off.slice() };
    });
    return normalize({ setup: f.id || '', parts: parts, options: options, lines: lines, perStudent: per });
  }

  /* The class's model: the one it saved, else what it has today read as
     one (a built form for a class on Build Your Own, else its Quick Report
     choices). */
  /* What a class saved before One Report, read as the Progress Reports
     screen read it: on the Quick Report unless it chose Build Your Own, or
     built a form before there was a choice; its form, or the starting
     one. modelFor reads this; nothing saves it. */
  function readSaved(rc: RORc | null) {
    var r = Object.assign({}, rc);
    if (r.progressMode !== 'grade' && r.progressMode !== 'build') r.progressMode = r.form ? 'build' : 'grade';
    r.form = S().formFor({ form: (rc && rc.form) as RsSaved | undefined });
    return r;
  }
  /* A class's model from its saved report settings, as Print Reports reads it. */
  function forConfig(rc: RORc) {
    return modelFor(Object.assign(readSaved(rc), { one: rc && rc.one }));
  }
  function modelFor(reportConfig: RORc) {
    var rc = reportConfig || {};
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
    var d = _def(key);
    return !!d && !(d.notIn && d.notIn.indexOf(_mode(cid)) >= 0) && (!d.offered || d.offered(cid));
  }
  /* Is the part on: for the class, or with sid for that student. */
  function isOn(m: ROModel, key: string, sid?: string) {
    var fb = _fb(key);
    if (fb) return !!m.feedback[fb.opt];
    var p = _per(m, sid!);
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
    var idx = ORDER.indexOf(key);
    if (idx < 0) idx = ORDER.length;
    var at = 0;
    list.forEach(function (k, i) {
      var j = ORDER.indexOf(k);
      if (j >= 0 && j < idx) at = i + 1;
    });
    list.splice(at, 0, key);
  }
  /* The parts that print for the class or for one student, in order. The
     docked response is last; one that follows the part above it keeps its
     place. */
  function order(m: ROModel, sid?: string) {
    var p = _per(m, sid!);
    var list = m.parts.filter(function (k) {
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
    var on = order(m, sid);
    return ORDER.filter(function (k) {
      return on.indexOf(k) < 0 && available(k, cid);
    });
  }
  function label(key: string, cid: string) {
    var fb = _fb(key);
    if (fb) return fb.label;
    var d = _def(key);
    if (!d) return key;
    return (d.labelIn && d.labelIn[_mode(cid)]) || d.label;
  }
  /* What was changed for one student only, counted. */
  function exceptions(m: ROModel, sid: string) {
    var p = _per(m, sid);
    if (!p) return 0;
    return (
      p.on.length +
      p.off.length +
      Object.keys(p.removed).reduce(function (n, k) {
        return n + (p as ROPer).removed[k].length;
      }, 0)
    );
  }
  /* The rows left off a part: the class's, and with sid that student's too. */
  function removedOf(m: ROModel, key: string, sid: string) {
    var out = (m.removed[key] || []).slice();
    var p = _per(m, sid);
    if (p && p.removed[key])
      p.removed[key].forEach(function (r) {
        if (out.indexOf(r) < 0) out.push(r);
      });
    return out;
  }
  function wordingOf(m: ROModel, key: string) {
    if (m.wording[key]) return _clone(m.wording[key]);
    return window.ReportBlocks && ReportBlocks.wordingOf ? ReportBlocks.wordingOf(key) : null;
  }

  /* A part's choices for the panel, with the class's values: [{ key, label,
     kind: 'toggle' | 'choice' | 'text' | 'lines', value, choices? }]. A
     block's come from the form engine's registry; an option another class
     style hides is left out. */
  function optionsFor(m: ROModel, key: string, cid: string) {
    var d = _def(key) as ROPartDef;
    if (!d) return [];
    var mode = _mode(cid);
    var saved = m.options[key] || {};
    var b = _blockOf(key);
    var all = ((b && b.options ? b.options : []) as ROOption[]).concat(d.options || []);
    var defs = all.filter(function (o) {
      if (d.hide && d.hide.indexOf(o.key) >= 0) return false;
      if ((o.hideIn && o.hideIn.indexOf(mode) >= 0) || (o.offered && !o.offered(cid))) return false;
      if (o.showIf) {
        var v = saved[o.showIf.key] != null ? saved[o.showIf.key] : _defOf(all, o.showIf.key);
        if ('not' in o.showIf ? v === o.showIf.not : v !== o.showIf.v) return false;
      }
      // Overall prints once: on its own line when that part is on.
      if (key === 'proficiency' && o.key === 'overall' && isOn(m, 'course-grade')) return false;
      return true;
    });
    var out: ROPanelOption[] = defs.map(function (o) {
      // 'auto' on a switch means the class's grading style decides; on a
      // choice it is one of the choices (Rows: As Graded).
      var def = o.def === 'auto' && !o.choices ? _auto(key, o.key, cid) : o.def;
      var value = saved[o.key] != null ? saved[o.key] : def;
      var name = (o.labelIn && o.labelIn[mode]) || o.label;
      if (o.choices)
        return {
          key: o.key,
          label: name,
          kind: 'choice',
          value: value,
          choices: o.choices.map(function (c) {
            return typeof c === 'object' ? c : { v: c, label: String(c) };
          }),
        };
      if (o.text || o.date) return { key: o.key, label: name, kind: o.date ? 'date' : 'text', value: value || '' };
      return { key: o.key, label: name, kind: 'toggle', value: !!value };
    });
    if (b && b.fill && b.lines)
      out.push({
        key: 'lines',
        label: b.linesLabel || 'Lines When Empty',
        kind: 'lines',
        value: m.lines[key] != null ? m.lines[key] : b.lines,
        min: b.minLines,
        max: b.maxLines,
      });
    if (key === 'text-block') {
      out.push({ key: 'title', label: 'Heading', kind: 'text', value: saved.title || '' });
      out.push({ key: 'text', label: 'Text', kind: 'text', long: true, value: saved.text || '' });
    }
    return out;
  }
  function _defOf(list: ROOption[], optKey: string) {
    var o = (list || []).filter(function (x) {
      return x.key === optKey;
    })[0];
    return o ? o.def : undefined;
  }
  /* An option the class's grading style decides until the teacher does. */
  function _auto(key: string, optKey: string, cid: string) {
    var show = window.ReportBlocks && ReportBlocks.showDefaults ? ReportBlocks.showDefaults(cid) : null;
    return show && optKey in show ? (show as Record<string, boolean>)[optKey] : false;
  }

  /* ── Changing the model (each returns a new model) ──────────── */

  function _edit(m: ROModel, fn: (next: ROModel) => void) {
    var next = _clone(m);
    fn(next);
    return normalize(next);
  }
  function _perOf(next: ROModel, sid: string) {
    if (!next.perStudent[sid]) next.perStudent[sid] = { on: [], off: [], removed: {} };
    return next.perStudent[sid];
  }
  function _without(list: string[], k: string) {
    return list.filter(function (x) {
      return x !== k;
    });
  }
  /* Switches a part on or off: for the class, or with sid for that student
     only (kept as a difference from the class). */
  function setOn(m: ROModel, key: string, on: boolean, sid: string) {
    var d = _def(key);
    var fb = _fb(key);
    if (!d && !fb) return m;
    if (d && d.locked) return m;
    return _edit(m, function (next) {
      if (fb) {
        next.feedback[fb.opt] = !!on;
        return;
      }
      if (sid) {
        var p = _perOf(next, sid);
        p.on = _without(p.on, key);
        p.off = _without(p.off, key);
        var classOn = next.parts.indexOf(key) >= 0;
        if (on && !classOn) p.on.push(key);
        if (!on && classOn) p.off.push(key);
        return;
      }
      next.parts = _without(next.parts, key);
      if (on) _insert(next.parts, key);
      next.setup = '';
    });
  }
  /* Moves a part to position `to` among the parts on the report. The
     letterhead stays first and a docked response last. */
  function canMove(key: string, m: ROModel) {
    return key !== 'header' && (key !== PINNED || (!!m && !docks(m)));
  }
  function move(m: ROModel, key: string, to: number) {
    if (!canMove(key, m) || m.parts.indexOf(key) < 0) return m;
    return _edit(m, function (next) {
      var list = _without(next.parts, key);
      var lo = 1;
      var hi = docks(next) && list.indexOf(PINNED) >= 0 ? list.indexOf(PINNED) : list.length;
      list.splice(Math.max(lo, Math.min(hi, to)), 0, key);
      next.parts = list;
      next.setup = '';
    });
  }
  function setOption(m: ROModel, key: string, optKey: string, value: unknown) {
    return _edit(m, function (next) {
      if (optKey === 'lines') {
        next.lines[key] = Number(value) || 0;
        return;
      }
      // A response let go of the foot starts where it printed: last.
      if (key === PINNED && optKey === 'place' && value === 'follow' && docks(next) && next.parts.indexOf(PINNED) >= 0)
        next.parts = _without(next.parts, PINNED).concat([PINNED]);
      if (!next.options[key]) next.options[key] = {};
      next.options[key][optKey] = value;
    });
  }
  /* Leaves a row off a part, or puts it back: for the class, or with sid
     for that student only. */
  function setRemoved(m: ROModel, key: string, rowKey: string, removed: boolean, sid: string) {
    return _edit(m, function (next) {
      var bag = sid ? _perOf(next, sid).removed : next.removed;
      var list = _without(bag[key] || [], rowKey);
      if (removed) list.push(rowKey);
      if (list.length) bag[key] = list;
      else delete bag[key];
      // Putting a row back for the class puts it back for a student who
      // had it off only because the class did; a student's own stays.
    });
  }
  /* Sets which rows are left off a part, all at once (the class's). */
  function setRemovedAll(m: ROModel, key: string, rowKeys: unknown[] | null, sid: string) {
    return _edit(m, function (next) {
      var bag = sid ? _perOf(next, sid).removed : next.removed;
      if (rowKeys && rowKeys.length) bag[key] = (rowKeys as string[]).slice();
      else delete bag[key];
    });
  }
  function setTitle(m: ROModel, key: string, text: unknown) {
    return _edit(m, function (next) {
      var t = String(text || '').trim();
      if (t && t !== _defaultTitle(key)) next.titles[key] = t;
      else delete next.titles[key];
    });
  }
  /* The class's wording for a reflection or the response; null puts the
     original back. */
  function setWording(m: ROModel, key: string, wording: unknown) {
    return _edit(m, function (next) {
      if (wording) next.wording[key] = wording;
      else delete next.wording[key];
    });
  }
  function clearStudent(m: ROModel, sid: string) {
    return _edit(m, function (next) {
      delete next.perStudent[sid];
    });
  }
  function _defaultTitle(key: string) {
    var d = _def(key);
    return (d && d.title) || '';
  }

  // old-app-only: start
  /* ── Drawing a part ─────────────────────────────────────────── */

  function _text(el: Element | null) {
    return ((el ? el.textContent : '') as string).replace(/\s+/g, ' ').trim();
  }
  /* A row's name as it prints: its first cell, without the small count a
     folder's row carries. */
  function _rowName(row: Element, nameSel: string) {
    var el = row.querySelector(nameSel) || row.firstElementChild || row;
    var copy = el.cloneNode(true) as Element;
    Array.prototype.forEach.call(copy.querySelectorAll('.report-prof-count'), function (x) {
      x.remove();
    });
    return _text(copy);
  }
  function _titleEl(root: Element) {
    return root.querySelector('.report-block-title') || root.querySelector('.report-strip-head b');
  }

  /* The options a block gets: the class's, the registry's fixed ones, its
     lines and its wording. */
  function _cellOf(m: ROModel, key: string, size?: string): ROCell {
    var d = _def(key) as ROPartDef;
    var o = Object.assign({}, m.options[key] || {}, d.fixed || {});
    var noEvidence = o.noEvidence as string | undefined;
    delete o.noEvidence;
    if (key === 'proficiency' && isOn(m, 'course-grade')) o.overall = false;
    if (d.wording && m.wording[key]) o.wording = m.wording[key];
    var cell: ROCell = { block: key, size: size === 'half' ? 'half' : 'row', options: o };
    if (noEvidence) cell.noEvidence = noEvidence;
    if (m.lines[key] != null) cell.lines = m.lines[key];
    return cell;
  }

  /* One part's HTML for one student, '' when it prints nothing. Rows the
     teacher left off are taken out, each row that can be is named
     (data-row), and the heading is the class's. */
  function partHtmlBare(
    m: ROModel,
    key: string,
    cid: string,
    student: FvStudent,
    ctx: ReportBlockCtx,
    stage: HTMLElement | null,
    size?: string,
  ) {
    var d = _def(key) as ROPartDef;
    if (!d) return '';
    var sid = student.id;
    var html = '';
    var ids: string[] | null = null; // the Assessments rows' assessment ids, in print order
    if (key === 'assessments') {
      var lo = _listOpts(m, sid);
      var part = G().listPart(cid, student, lo, stage as HTMLElement);
      // Only Missing Work lists every missing piece: no row can be left off.
      ids = lo.missingOnly
        ? null
        : (part.list as { id: string }[]).map(function (r) {
            return r.id;
          });
      html = part.html
        ? '<div class="one-part one-assessments"><div class="report-block-title">' +
          (lo.missingOnly ? 'Missing Work' : 'Assessments') +
          '</div>' +
          part.html +
          '</div>'
        : '';
    } else if (key === 'category-summary') {
      var sum = G().summaryHtml(cid, student, _listOpts(m, sid), stage);
      html = sum ? '<div class="one-part one-summary">' + sum + '</div>' : '';
    } else if (key === 'course-grade') {
      html = '<div class="one-part one-grade">' + G().termHtml(cid, student, ctx) + '</div>';
    } else {
      html = S().one.cellHtml(_cellOf(m, key, size), cid, student, ctx) || '';
    }
    if (!html) return '';
    var title = m.titles[key] || d.title || '';
    var gone = d.rows ? removedOf(m, key, sid) : [];
    if (!title && !d.rows && !ids) return html;
    var tpl = document.createElement('div');
    // html-safe: html is this part's own render above (a ReportBlocks block or GradeReport's table, both escaped), parsed in a detached div
    tpl.innerHTML = html;
    if (title) {
      var t = key === 'course-grade' ? tpl.querySelector('.gr-term span') : _titleEl(tpl);
      if (t) t.textContent = title;
    }
    if (ids) {
      // Each row of the list names its assessment, for the page's controls.
      Array.prototype.forEach.call(tpl.querySelectorAll(SPLIT_SEL.gr), function (row, i) {
        if (ids && ids[i] != null) row.setAttribute('data-row', ids[i]);
      });
    }
    if (d.rows) {
      Array.prototype.forEach.call(tpl.querySelectorAll(d.rows.sel), function (row) {
        var name = _rowName(row, (d.rows as { sel: string; name: string }).name);
        if (gone.indexOf(name) >= 0) row.remove();
        else row.setAttribute('data-row', name);
      });
      if (gone.length) _tidy(tpl, gone);
    }
    return tpl.innerHTML;
  }

  /* After rows are left off a block: a folder's heading with no row left
     under it goes too, and so does a line under the table that names a row
     left off (Proficiency's Strongest Now and Next Focus). */
  function _tidy(root: Element, gone: string[]) {
    Array.prototype.forEach.call(root.querySelectorAll('tr.report-ct-group'), function (g) {
      var next = g.nextElementSibling;
      if (!next || next.classList.contains('report-ct-group')) g.remove();
    });
    var kept = (
      Array.prototype.map.call(root.querySelectorAll('[data-row]'), function (row) {
        return row.getAttribute('data-row');
      }) as string[]
    ).sort(function (x, y) {
      return y.length - x.length;
    });
    Array.prototype.forEach.call(root.querySelectorAll('.report-prof-fact'), function (line) {
      var text = _text(line);
      kept.forEach(function (name) {
        if (name) text = text.split(name).join(' ');
      });
      if (
        gone.some(function (name) {
          return text.indexOf(name) >= 0;
        })
      )
        line.remove();
    });
    var facts = root.querySelector('.report-prof-facts');
    if (facts && !facts.children.length) facts.remove();
  }

  /* The Assessments part's choices as GradeReport reads them, with the
     assessments left off the list. */
  function _listOpts(m: ROModel, sid: string): ROListOpts {
    var o = Object.assign(
      {
        ungraded: true,
        numbers: false,
        order: 'oldest',
        date: true,
        category: true,
        score: true,
        percent: true,
        word: false,
        catGrade: true,
        organize: 'list',
        per: 5,
        columns: 'one',
        range: 'all',
        missingOnly: false,
      },
      m.options.assessments || {},
    );
    var omit: Record<string, boolean> = {};
    removedOf(m, 'assessments', sid).forEach(function (id) {
      omit[id] = true;
    });
    var hide: Record<string, boolean> = {};
    if (o.date === false) hide.date = true;
    if (o.category === false) hide.category = true;
    // Score is a Letter class's choice: a Result always prints
    // (GradeReport.listPart).
    if (o.score === false) hide.score = true;
    return {
      summary: true,
      ungraded: o.ungraded !== false,
      numbers: !!o.numbers,
      order: o.order === 'newest' ? 'newest' : 'oldest',
      name: (m.options.header || {}).name === 'first' ? 'first' : 'preferred',
      omit: omit,
      hide: hide,
      percent: o.percent !== false,
      word: o.word === true,
      catGrade: o.catGrade !== false,
      organize: o.organize,
      per: o.per,
      columns: o.columns === 'two' ? 'two' : 'one',
      range: o.range === 'term' || o.range === 'last10' ? o.range : 'all',
      missingOnly: o.missingOnly === true,
    };
  }

  /* The rows a teacher can leave off a part, for one student, whether or
     not they are off now: [{ key, label, sub?, result?, removed }]. For the
     Assessments part, every assessment the list can show. */
  function rowsOfBare(m: ROModel, key: string, cid: string, student: FvStudent, ctx: ReportBlockCtx): ROPickRow[] {
    var d = _def(key);
    if (!d) return [];
    var gone = removedOf(m, key, student.id);
    if (key === 'assessments') {
      var o = _listOpts(m, student.id);
      o.omit = {};
      return G()
        .rows(cid, student, o)
        .map(function (r) {
          return {
            key: r.id,
            label: r.title,
            sub: [r.date, r.category].filter(Boolean).join(' · '),
            result: G().resultText(r) || (r.score ? r.score : ''),
            missing: r.note === 'Missing',
            removed: gone.indexOf(r.id) >= 0,
          };
        });
    }
    if (!d.rows) return [];
    var bare = _clone(m);
    delete bare.removed[key];
    if (bare.perStudent[student.id]) delete bare.perStudent[student.id].removed[key];
    var stage = document.createElement('div');
    // html-safe: partHtml's own render, parsed in a detached div to read its rows' names
    stage.innerHTML = partHtml(bare, key, cid, student, ctx, null);
    return Array.prototype.map.call(stage.querySelectorAll('[data-row]'), function (row: Element) {
      var name = row.getAttribute('data-row') as string;
      return { key: name, label: name, removed: gone.indexOf(name) >= 0 };
    }) as ROPickRow[];
  }

  /* ── The layout ─────────────────────────────────────────────── */

  var SPLIT_SEL: Record<string, string> = {
    gr: '.gr-table > .gr-row:not(.gr-head)',
    table: 'table > tbody > tr',
  };
  /* What a reflection prints under its table: the items to tick, then
     each question with its lines. Each is cut from the next as a table's
     rows are, so the part starts where there is room and goes on. */
  var TAIL_SEL = '.report-reflect-checks, .report-reflect-q';
  /* The pieces a part can be cut between, in print order: its table's
     rows, then what prints under the table. */
  function _items(root: Element, split: string) {
    var rows = Array.prototype.slice.call(root.querySelectorAll(SPLIT_SEL[split as string] || SPLIT_SEL.table));
    if (split !== 'table' || !rows.length) return rows;
    var table = rows[0].closest('table');
    return rows.concat(
      Array.prototype.filter.call(root.querySelectorAll(TAIL_SEL), function (x) {
        return !table.contains(x);
      }),
    );
  }

  /* Each cell at its width in the stage: px, and for a part that can be
     cut between its rows, each row's height and the rest (chrome). */
  function _measure(stage: Element, cells: ROLayoutCell[]) {
    // html-safe: each c.html is partHtml's render (escaped blocks and tables); keys are registry keys; widths are numbers
    stage.innerHTML = cells
      .map(function (c) {
        return _cellTag(c.key, c.size, c.html, 0);
      })
      .join('');
    Array.prototype.forEach.call(stage.children, function (el, i) {
      var c = cells[i];
      c.px = el.offsetHeight;
      var split = ((_def(c.key) || {}) as ROPartDef).split;
      if (!split || c.size === 'half') return;
      if (split === 'gr' && el.querySelector('.gr-item')) return _measureItems(el, c);
      // One table only: a block that lays its rows out in two tables is
      // not cut.
      if (split === 'table' && el.querySelectorAll('table').length !== 1) return;
      var rows = _items(el, split);
      if (rows.length < 2) return;
      // A table's pieces are measured as they print (layoutStudent): its
      // heading, and what prints only with its first or last rows, differ
      // piece to piece.
      c.measured = split === 'table';
      var tops = Array.prototype.map.call(rows, function (r) {
        return r.getBoundingClientRect().top;
      }) as number[];
      var bottom = rows[rows.length - 1].getBoundingClientRect().bottom;
      c.rows = tops.map(function (t, j) {
        return (j + 1 < tops.length ? tops[j + 1] : bottom) - t;
      });
      // A heading row in the table (a folder, a reflection's heading) stays
      // with the row under it: a page never ends on one.
      c.keep = Array.prototype.map.call(rows, function (r) {
        return !!(r.classList && r.classList.contains('report-ct-group'));
      }) as boolean[];
      c.chrome = Math.max(0, (c.px as number) - (bottom - tops[0]));
    });
  }

  /* The Assessments list in groups or side by side (GradeReport.listPart):
     each row with the heading over it is one item. Side by side, an item
     counts half its height (two columns share the depth), and the rest
     (chrome) keeps room for a heading a piece may add ("March
     (continued)", at its top and at the right column's) and for the
     columns coming out a row uneven, so a piece is never taller than it
     is said to be. */
  function _measureItems(el: Element, c: ROLayoutCell) {
    var items = el.querySelectorAll('.gr-item');
    if (items.length < 2) return;
    var two = !!el.querySelector('.gr-cols');
    var head = 0;
    Array.prototype.forEach.call(el.querySelectorAll('.gr-ghead'), function (h) {
      head = Math.max(head, h.getBoundingClientRect().height);
    });
    var hs = Array.prototype.map.call(items, function (it) {
      return it.getBoundingClientRect().height;
    }) as number[];
    var sum = hs.reduce(function (a, b) {
      return a + b;
    }, 0);
    var tallest = Math.max.apply(null, hs);
    c.rows = hs.map(function (h) {
      return two ? h / 2 : h;
    });
    c.chrome = Math.max(0, (c.px as number) - (two ? sum / 2 : sum)) + head * (two ? 2 : 1) + (two ? tallest : 0);
  }

  /* A part with only rows [start, end); a later piece's heading ends
     "(continued)". */
  function _pieceHtml(key: string, html: string, part: { start: number; end: number }) {
    var split = ((_def(key) || {}) as ROPartDef).split;
    if (split === 'gr' && html.indexOf('gr-item') >= 0) return G().listPiece(html, part.start, part.end);
    var tpl = document.createElement('div');
    // html-safe: html is this part's own render (partHtml), parsed in a detached div
    tpl.innerHTML = html;
    var all = _items(tpl, split!);
    var total = all.length;
    var holder = total ? all[0].closest('table, .gr-table') : null;
    var kept = all.slice(part.start, part.end);
    var holds = function (node: Node, list: Node[]) {
      return list.some(function (r) {
        return node === r || (node.contains && node.contains(r));
      });
    };
    // What follows the table: what prints under it goes with its own
    // piece; anything else (a line under the table) prints with the last.
    var under: Node[] = [];
    for (var up = holder; up && up.parentNode && up.parentNode !== tpl; up = up.parentNode) {
      for (var sib = up.nextSibling; sib; sib = sib.nextSibling) under.push(sib);
    }
    under.forEach(function (x) {
      if (holds(x, all) ? !holds(x, kept) : part.end < total) (x as Element).remove();
    });
    all.forEach(function (r) {
      if (kept.indexOf(r) < 0) r.remove();
    });
    var title = _titleEl(tpl);
    for (var node = holder; node && node.parentNode && node.parentNode !== tpl; node = node.parentNode) {
      if (part.start > 0) {
        var before = node.previousSibling;
        while (before) {
          var prev = before.previousSibling;
          if (!(title && (before === title || (before.contains && before.contains(title))))) before.remove();
          before = prev;
        }
      }
    }
    // A piece with none of the table's rows prints no table.
    if (holder && !holds(holder, kept)) holder.remove();
    if (part.start > 0) {
      var t = _titleEl(tpl);
      if (t) t.textContent = (t.textContent as string).replace(/\s*\(continued\)$/, '') + ' (continued)';
    }
    return tpl.innerHTML;
  }

  /* The height rows [start, end) of a part print at as one piece, drawn in
     the stage as the page draws it; each piece is measured once. */
  function _pieceMeasure(stage: HTMLElement, c: ROLayoutCell) {
    var total = (c.rows as number[]).length;
    var seen: Record<string, number> = {};
    return function (start: number, end: number) {
      if (start <= 0 && end >= total) return c.px as number;
      var k = start + ':' + end;
      if (seen[k] == null) {
        // html-safe: _pieceHtml cuts this part's own render (partHtml); the key is a registry key
        stage.innerHTML = _cellTag(c.key, c.size, _pieceHtml(c.key, c.html, { start: start, end: end }), 0);
        seen[k] = (stage.firstChild as HTMLElement).offsetHeight;
      }
      return seen[k];
    };
  }

  function _cellTag(key: string, size: string, html: string, minH: number) {
    var b = _blockOf(key);
    return (
      '<div class="sheet-cell' +
      (b && b.fill ? ' sheet-fill' : '') +
      '" data-block="' +
      esc(key) +
      '" data-part="' +
      esc(key) +
      '" data-size="' +
      size +
      '" style="width:' +
      S().cellWidth(size) +
      'px;min-height:' +
      minH +
      'px">' +
      html +
      '</div>'
    );
  }
  function _rowTag(row: RORow, htmlOf: Record<string, string>, extra: string) {
    return (
      '<div class="sheet-row' +
      (extra || '') +
      (row.carried ? ' sheet-row-carried' : '') +
      '" style="min-height:' +
      row.h +
      'px">' +
      row.cells
        .map(function (c) {
          var html = htmlOf[c.id] || '';
          if (c.part) html = _pieceHtml(c.id, html, c.part);
          return _cellTag(c.id, c.size, html, row.h);
        })
        .join('') +
      '</div>'
    );
  }

  /* What a side is called above it on screen. */
  function _sideLabel(i: number, sheets: number, what: string) {
    var side = i % 2 ? 'Back' : 'Front';
    return (sheets > 1 ? 'Sheet ' + (Math.floor(i / 2) + 1) + ' · ' : '') + side + (what ? ' · ' + what : '');
  }

  /* Lays one student's report out. opts: { paper, stage }. Returns what
     ReportSheets.renderPreview and classSummary read (the preview, the fit
     line, Everyone, Print Reports and the printed copies read it), plus
     cards and feedbackSides, and parts: the keys that printed something. */
  function layoutStudentBare(
    m: ROModel,
    cid: string,
    student: FvStudent,
    ctx: ReportBlockCtx,
    opts: { paper?: string; stage?: HTMLElement },
  ) {
    opts = opts || {};
    var sheetsApi = S();
    var paper = sheetsApi.one.PAPER[opts.paper as string] ? opts.paper : 'letter';
    var H = sheetsApi.sideHeight(paper as string);
    var GAP = sheetsApi.GAP;
    var stage = opts.stage as HTMLElement;
    var sid = student.id;
    var keys = order(m, sid).filter(function (k) {
      return available(k, cid);
    });
    var htmlOf: Record<string, string> = {};
    var cells: ROLayoutCell[] = [];
    keys.forEach(function (k) {
      var html = partHtml(m, k, cid, student, ctx, stage);
      htmlOf[k] = html;
      if (html) cells.push({ key: k, size: 'row', html: html });
    });
    // Attendance and Missing Work sit side by side when they are next to
    // each other and both print.
    var rows: ROLayoutCell[][] = [];
    var dock = docks(m);
    var body = cells.filter(function (c) {
      return !dock || c.key !== PINNED;
    });
    for (var i = 0; i < body.length; i++) {
      var a = body[i];
      var b = body[i + 1];
      if (b && ((_def(a.key) || {}) as ROPartDef).half && ((_def(b.key) || {}) as ROPartDef).half) {
        // Drawn again at the width they print at: a block lays itself out
        // differently side by side.
        var ha = partHtml(m, a.key, cid, student, ctx, stage, 'half');
        var hb = partHtml(m, b.key, cid, student, ctx, stage, 'half');
        if (!ha || !hb) {
          rows.push([a]);
          continue;
        }
        a.size = b.size = 'half';
        htmlOf[a.key] = a.html = ha;
        htmlOf[b.key] = b.html = hb;
        rows.push([a, b]);
        i++;
      } else rows.push([a]);
    }
    var slip = dock
      ? cells.filter(function (c) {
          return c.key === PINNED;
        })[0]
      : null;
    _measure(stage, cells);
    var headLine = ReportBlocks.renderContinuedLine(cid, student, sheetsApi.optionsFor(_cellOf(m, 'header')));
    // html-safe: headLine is ReportBlocks.renderContinuedLine, its text esc()'d
    stage.innerHTML = headLine;
    var headPx = stage.firstChild ? (stage.firstChild as HTMLElement).offsetHeight : 0;
    var packRows = [
      rows.map(function (row) {
        return row.map(function (c) {
          var cell: ROPackCell = {
            id: c.key,
            size: c.size,
            px: c.px as number, // _measure set it
            rows: c.rows,
            chrome: c.chrome,
            keep: c.keep,
          };
          if (c.measured) cell.pieceH = _pieceMeasure(stage, c);
          return cell;
        });
      }),
    ];
    var r = sheetsApi.pack(packRows, { H: H, gap: GAP, head: headPx });
    var sides = r.sides as ROSide[];
    // The response slip docks at the foot of the last side of the report,
    // or on a side of its own when there is no room left there.
    if (slip) sides = window.ReportResponse.dock(sides, slip.px as number, H, headPx, GAP); // _measure set it
    sides.forEach(function (sd) {
      sd.over = sd.rows.some(function (row) {
        return row.y + row.h > H;
      });
    });
    // Feedback Pages, after the report.
    var fb: { body(from: number, to: number): string[]; count: number; over: boolean; cards: number } | null = null;
    if (m.feedback.rubrics || m.feedback.comments || m.feedback.observations) {
      var lo = _listOpts(m, sid);
      // A card carries its row's number when the Assessments list prints
      // numbered, so a reader can find the card from the list.
      var numbered: GradeReportRow[] = [];
      if (
        lo.numbers &&
        cells.some(function (c) {
          return c.key === 'assessments';
        })
      ) {
        numbered = G().printedRows(cid, student, lo);
      }
      removedOf(m, 'fb', sid).forEach(function (id) {
        lo.omit[id] = true;
      });
      fb = G().feedbackPages(
        cid,
        student,
        ctx,
        {
          rubrics: m.feedback.rubrics,
          comments: m.feedback.comments,
          observations: m.feedback.observations,
          termComment: false,
          numbers: numbered.length > 0,
          order: lo.order,
          name: lo.name,
          omit: lo.omit,
        },
        numbered,
        stage,
        H,
      );
    }
    var bodySides = sides.length;
    var fbBodies = fb ? fb.body(bodySides + 1, bodySides + fb.count) : [];
    var sideCount = bodySides + fbBodies.length;
    var sheetCount = Math.max(1, Math.ceil(sideCount / 2));
    var comment = cells.filter(function (c) {
      return c.key === 'teacher-narrative';
    })[0];
    var noComment = !!comment && /report-ruled-empty/.test(comment.html);
    var noAttendance = keys.indexOf('term-attendance') >= 0 && !htmlOf['term-attendance'];
    var over = r.over || !!(fb && fb.over);
    var badge = over
      ? 'Too long'
      : noComment && sheetCount === 1
        ? 'No comment'
        : sheetCount === 1
          ? '1 sheet'
          : sheetCount + ' sheets';
    var html =
      '<div class="sheet-student one-student" data-action="fitMapPick" data-sid="' +
      esc(sid) +
      '" data-sheets="' +
      sheetCount +
      '" data-continued="' +
      r.continued.length +
      '" data-after="' +
      r.after.length +
      '"><div class="sheet-student-head no-print"><span class="sheet-student-name">' +
      esc(fullName(student)) +
      '</span><span class="sheet-badge ' +
      (over || sheetCount > 1 ? 'over' : noComment ? 'none' : 'ok') +
      '">' +
      badge +
      '</span></div>';
    for (var s = 0; s < sheetCount * 2; s++) {
      var side = sides[s] || null;
      var fbHtml = s >= bodySides ? fbBodies[s - bodySides] : null;
      html += '<div class="sheet-zoom" data-side="' + s + '"><div class="sheet-label no-print">';
      if (fbHtml) {
        html +=
          _sideLabel(s, sheetCount, 'Feedback') +
          '</div>' +
          G().sideHtml(fbHtml, paper as string, 'side', s, 'fb-sheet');
      } else if (side) {
        var prints = side.pinned || side.rows.length > 0;
        html +=
          _sideLabel(s, sheetCount, side.kind === 'after' ? 'After the Report' : '') +
          '</div><div class="report-sheet one-sheet one-flat' +
          (side.over ? ' sheet-overflow' : '') +
          '" data-paper="' +
          paper +
          '" data-kind="' +
          side.kind +
          '"><div class="sheet-body">' +
          (side.head && prints ? headLine : '') +
          side.rows
            .map(function (row) {
              return _rowTag(row, htmlOf, '');
            })
            .join('') +
          (side.pinned
            ? _rowTag(
                { h: side.pinned.h, cells: [{ id: PINNED, size: 'row', h: side.pinned.h }] },
                htmlOf,
                ' sheet-pinned',
              )
            : '') +
          '</div></div>';
      } else {
        html +=
          _sideLabel(s, sheetCount, 'Blank') +
          '</div><div class="report-sheet sheet-blank-side" data-paper="' +
          paper +
          '"><div class="sheet-body"><div class="sheet-blank">This side is left blank.</div></div></div>';
      }
      html += '</div>';
    }
    html += '</div>';
    return {
      html: html,
      sheets: sheetCount,
      sides: sideCount,
      continued: r.continued,
      after: r.after.map(function (k: string) {
        return label(k, cid);
      }),
      over: over,
      feedbackOver: !!(fb && fb.over),
      used: cells.reduce(function (n, c) {
        return n + (c.px || 0);
      }, 0),
      free: [],
      commentLines: 0,
      room: 0,
      noComment: noComment,
      noAttendance: noAttendance,
      badge: badge,
      cards: fb ? fb.cards : 0,
      feedbackSides: fbBodies.length,
      parts: cells.map(function (c) {
        return c.key;
      }),
    };
  }

  /* A layout function for ReportSheets.renderPreview and classSummary. */
  function layoutWith(m: RORaw) {
    var model = normalize(m);
    return function (
      cid: string,
      student: FvStudent,
      ctx: ReportBlockCtx,
      opts: { paper?: string; stage?: HTMLElement },
    ) {
      return layoutStudent(model, cid, student, ctx, opts);
    };
  }
  // old-app-only: end

  return {
    GROUPS: GROUPS,
    PARTS: PARTS,
    FEEDBACK: FEEDBACK,
    SETUPS: SETUPS,
    PINNED: PINNED,
    normalize: normalize,
    fromSetup: fromSetup,
    fromGrade: fromGrade,
    fromForm: fromForm,
    modelFor: modelFor,
    readSaved: readSaved,
    forConfig: forConfig,
    available: available,
    isOn: isOn,
    order: order,
    offParts: offParts,
    label: label,
    groupOf: function (key: string) {
      var d = _def(key);
      return d ? d.group : 1;
    },
    canMove: canMove,
    docks: docks,
    exceptions: exceptions,
    removedOf: removedOf,
    wordingOf: wordingOf,
    optionsFor: optionsFor,
    setOn: setOn,
    move: move,
    setOption: setOption,
    setRemoved: setRemoved,
    setRemovedAll: setRemovedAll,
    setTitle: setTitle,
    setWording: setWording,
    clearStudent: clearStudent,
    // old-app-only: start
    partHtml: partHtml,
    pieceHtml: _pieceHtml,
    rowsOf: rowsOf,
    layoutStudent: layoutStudent,
    layoutWith: layoutWith,
    // old-app-only: end
  };
})();

window.ReportOne = ReportOne; // bridge until the classic files that read it import it

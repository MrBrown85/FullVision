// @ts-check
/* report-sheets.js — The report form as sides of rows.
   A report is a Front and a Back (and any further side the teacher adds).
   Each side is a stack of rows; a row is one block at Row width, or one
   or two blocks at Side by Side width. A block keeps its side for every
   student; its height is whatever the student's content needs, so the
   rows close up and the room left stays at the bottom of the side. A side
   that is too full for one student carries its last rows onto a continued
   side for that student only; a block taller than a whole side prints
   after the report. Nothing is shrunk, clipped or hidden per student. The
   same HTML is on screen and on paper.
   docs/DECISIONS.md "Report forms"; docs/report-forms-plan.md Phase 8. */
export const ReportSheets = (function () {
  'use strict';

  var PX_PER_IN = 96;
  /** @type {Record<string, RsPaper>} */
  var PAPER = {
    // The paper by name and portrait, not inches, so the print dialog picks
    // the Legal tray instead of shrinking the sheet onto Letter (DECISIONS
    // "Printed class grade sheet" 11).
    letter: { w: 8.5, h: 11, size: 'letter portrait' },
    legal: { w: 8.5, h: 14, size: 'legal portrait' },
  };
  /* The sheet's padding: the letterhead sits near the top; the content
     column is 720px wide on both papers. */
  var PAD_TOP = 24;
  var PAD_SIDE = 48;
  var PAD_BOTTOM = 36;
  var PAGE_STYLE_ID = 'report-sheets-page';

  /* ── The layout model (v6) ────────────────────────────────────
     sides[i].rows[j].cells: one cell { block, size, options?, noEvidence?,
     lines? } at size 'row', or one or two at size 'half' (two make a pair;
     one alone prints at half width). The letterhead is always the first
     row of the first side; its options are kept. One block may be pinned:
     always the last row of its side, docked to the bottom (the Parent /
     Guardian Response). `lines` is the writing room of a fill block (the
     comment's ruled lines when a student has none; the Response's comments
     box). perStudent holds blocks left off one student's report. The
     Parent / Guardian Response and the student reflection are placed,
     never reworded (DECISIONS "Report forms" 5). */
  var GAP = 12;
  var ROW_W = 720;
  var HALF_W = (ROW_W - GAP) / 2;
  /* One ruled line, from reports.css (.report-ruled repeats every 22px). */
  var LINE_PX = 22;
  /* A v5 (grid) form's rows were 20px; a comment box's chrome about 40px. */
  var ROW_PX = 20;
  var BOX_PX = 40;

  /**
   * @param {string} block
   * @param {string} [size]
   * @param {Partial<RsCell>} [extra]
   * @returns {RsCell}
   */
  function _c(block, size, extra) {
    /** @type {RsCell} */
    var cell = { block: block, size: size || 'row' };
    if (extra)
      Object.keys(extra).forEach(function (k) {
        cell[k] = extra[k];
      });
    return cell;
  }
  /**
   * @param {...RsCell} cells
   * @returns {RsRow}
   */
  function _row(...cells) {
    return { cells: cells };
  }
  /* A new report: the student's name and their Assignment Grades, a
     printout of how they are doing. Teachers add the rest. */
  /** @type {RsForm} */
  var FORM_DEFAULT = {
    v: 6,
    id: 'grades',
    name: 'Grades',
    type: 'standard',
    sides: [
      { rows: [_row(_c('header')), _row(_c('grade-table', 'row', { options: { columns: 'one' } }))] },
      { rows: [] },
    ],
    pinned: null,
    perStudent: {},
  };
  /* The Report Card starter, from the audit canvas. */
  /** @type {RsForm} */
  var FORM_REPORT_CARD = {
    v: 6,
    id: 'report-card',
    name: 'Report Card',
    type: 'standard',
    sides: [
      {
        rows: [
          _row(_c('header')),
          _row(_c('proficiency')),
          _row(_c('legend')),
          _row(_c('teacher-narrative', 'row', { lines: 10 })),
          _row(_c('term-attendance', 'half'), _c('missing-work', 'half')),
        ],
      },
      {
        rows: [_row(_c('self-assessment')), _row(_c('grade-table')), _row(_c('parent-response', 'row', { lines: 3 }))],
      },
    ],
    pinned: 'parent-response',
    perStudent: {},
  };
  /* The Report Card starter, made whole. */
  /** @returns {RsForm} */
  function form() {
    return normalizeForm(FORM_REPORT_CARD);
  }

  /* Every block a form can hold. Labels, the palette group and the options
     a block offers live here, not in the saved form. `half: false` keeps a
     block at Row width (the letterhead, the two reflection forms). `fill`
     blocks rule lines into the room their box leaves and take `lines` of
     writing room (`minLines`..`maxLines`); `table` blocks are cut at their
     rows when they print after the report. A `retired` block is left out
     of the palette; a saved layout that has one keeps it. An option's
     `choices` are numbers or { v, label }; a `text` option is a line the
     teacher writes. */
  /** @type {Record<string, RsBlockDef>} */
  var BLOCKS = {
    header: {
      label: 'Letterhead',
      locked: true,
      half: false,
      group: null,
      options: [
        { key: 'school', label: 'School', def: true },
        { key: 'teacher', label: 'Teacher', def: true },
        { key: 'dates', label: 'Term Dates', def: true },
        { key: 'studentNumber', label: 'Student Number', def: true },
        {
          key: 'name',
          label: 'Name',
          def: 'preferred',
          choices: [
            { v: 'preferred', label: 'Preferred Name' },
            { v: 'first', label: 'First Name' },
          ],
        },
      ],
    },
    // Proficiency replaces Overall and Competencies, the Competency Table
    // and Growth Since Last Report (plan PR 3): figures, never dots.
    proficiency: {
      label: 'Proficiency',
      group: 'Grades',
      noEvidence: true,
      options: [
        {
          key: 'rows',
          label: 'Rows',
          // As Graded: a folder that counts as one in the grade prints as
          // one row, so the report shows what the grade is made of.
          def: 'auto',
          choices: [
            { v: 'auto', label: 'As Graded' },
            { v: 'group', label: 'Each Folder' },
            { v: 'each', label: 'Each Competency' },
          ],
          groups: true,
        },
        // Students and families read a proficiency, never a figure out of
        // 4 (DECISIONS, "Student-facing levels are proficiencies",
        // 2026-11-12): a Proficiency class prints the word whatever these
        // say, so neither is offered there; a Both class's Score is its %.
        // One Report's panel reads hideIn and labelIn (ReportOne.optionsFor).
        { key: 'score', label: 'Score out of 4', def: true, hideIn: ['proficiency'], labelIn: { both: 'Percent' } },
        { key: 'word', label: 'Proficiency Word', def: 'auto', hideIn: ['proficiency', 'both'] },
        { key: 'change', label: 'Change', def: true },
        { key: 'assessed', label: 'Assessed Count', def: true },
        { key: 'overall', label: 'Overall', def: true },
        { key: 'facts', label: 'Highest and Lowest Lines', def: true },
        {
          key: 'order',
          label: 'Order',
          def: 'curriculum',
          choices: [
            { v: 'curriculum', label: 'Curriculum' },
            { v: 'lowest', label: 'Lowest First' },
          ],
        },
      ],
    },
    'academic-summary': { label: 'Overall and Competencies', group: 'Grades', retired: true },
    'competency-table': {
      label: 'Competency Table',
      table: true,
      group: 'Grades',
      retired: true,
      noEvidence: true,
      options: [
        { key: 'evidence', label: 'Evidence Count', def: true },
        { key: 'ican', label: 'I-can Statements', def: false },
        { key: 'assignments', label: 'Assignment Names', def: false },
      ],
    },
    // Assignment Grades and Missing Work are One Report's Assessments part
    // now (report-one.js _fold): kept so a saved form's cell is read, with
    // its options, and becomes that part.
    'grade-table': { label: 'Assignment Grades', group: 'Grades', retired: true },
    'term-glance': { label: 'This Term at a Glance', group: 'Grades', retired: true },
    growth: { label: 'Growth Since Last Report', table: true, group: 'Grades', retired: true },
    'missing-work': { label: 'Missing Work', group: 'Grades', retired: true },
    // Totals to date from the Term Questionnaire (classes absent, times late).
    // Not 'attendance': an older block by that name was retired, and forms
    // saved with it drop it.
    'term-attendance': {
      label: 'Attendance',
      group: 'Grades',
      options: [
        {
          key: 'period',
          label: 'Period',
          def: 'term',
          choices: [
            { v: 'term', label: 'This Term' },
            { v: 'year', label: 'Year to Date' },
          ],
        },
        { key: 'late', label: 'Times Late', def: true },
      ],
    },
    'section-outcomes': { label: 'Learning Outcomes', group: 'Grades', retired: true },
    'score-distribution': { label: 'Score Distribution', group: 'Grades', retired: true },
    'section-chart': { label: 'Section Chart', group: 'Grades', retired: true },
    'teacher-narrative': {
      label: 'Teacher Comment',
      fill: true,
      lines: 10,
      minLines: 3,
      maxLines: 16,
      group: 'Comments and Evidence',
    },
    observations: { label: 'Observations', group: 'Comments and Evidence', retired: true },
    // Next Steps and Progress in One Area share
    // the student's Focus Area: the competency picked in the Term
    // Questionnaire, else the one with the biggest change (plan PR 5).
    'next-steps': {
      label: 'Next Steps',
      group: 'Comments and Evidence',
      options: [
        {
          key: 'areas',
          label: 'Competencies',
          def: 'focus',
          choices: [
            { v: 'focus', label: 'Focus Area' },
            { v: 'two', label: 'Focus Area and Next Lowest' },
          ],
        },
        { key: 'latest', label: 'Latest Score', def: true },
      ],
    },
    progress: {
      label: 'Progress in One Area',
      group: 'Grades',
      options: [
        {
          key: 'area',
          label: 'Area',
          def: 'focus',
          choices: [
            { v: 'focus', label: 'Focus Area' },
            { v: 'lowest', label: 'Lowest Now' },
            { v: 'highest', label: 'Highest Now' },
          ],
        },
        { key: 'list', label: 'Every Score This Term', def: true },
        { key: 'startNow', label: 'Start and Now', def: true },
        { key: 'best', label: 'Best', def: true },
        { key: 'latest', label: 'Latest', def: true },
        { key: 'toward', label: 'Working Toward', def: true },
      ],
    },
    // Learning Dispositions print how often, Rarely to Consistently (plan
    // PR 6); Developing now only means proficiency.
    'learner-dimensions': {
      label: 'Learning Dispositions',
      group: 'Learner Profile',
      options: [
        { key: 'rated', label: 'Only Rated Habits', def: true },
        { key: 'desc', label: 'What Each Habit Means', def: true },
        { key: 'scale', label: 'What the Words Mean', def: true },
        // A column of circles for the student to rate each habit by hand.
        { key: 'student', label: 'Student Self-Assessment', def: false },
      ],
    },
    'core-competencies': {
      label: 'Core Competencies',
      group: 'Learner Profile',
      retired: true,
      noEvidence: true,
      options: [{ key: 'intro', label: 'Introduction', def: true }],
    },
    // The student's own words from Student Voice: About Me, the Core
    // Competency reflection and the Goal Check-In.
    'self-assessment': {
      label: 'Self-Assessment and Goal',
      group: 'Student Voice',
      options: [
        { key: 'strength', label: 'Strength', def: true },
        { key: 'core', label: 'Core Competency Answers', def: true },
        { key: 'goal', label: 'Goal and Check-In', def: true },
      ],
    },
    'student-reflection-learning': {
      label: 'Reflection: My Learning',
      half: false,
      group: 'Student Voice',
      options: [{ key: 'writeLines', label: 'Lines to Write On', def: 3, choices: [2, 3, 4, 6] }],
    },
    'student-reflection-habits': {
      label: 'Reflection: My Habits',
      half: false,
      group: 'Student Voice',
      options: [{ key: 'writeLines', label: 'Lines to Write On', def: 3, choices: [2, 3, 4, 6] }],
    },
    'parent-response': {
      label: 'Parent / Guardian Response',
      fill: true,
      lines: 3,
      minLines: 1,
      maxLines: 8,
      linesLabel: 'Comments Box Height',
      group: 'Family',
      pinnable: true,
    },
    legend: { label: 'Proficiency Legend', group: 'Family' },
    'text-block': { label: 'Text Block', fill: true, group: 'Family' },
  };

  /**
   * @param {unknown} v
   * @param {number} d
   * @returns {number}
   */
  function _int(v, d) {
    var n = v == null || v === '' ? NaN : Number(v);
    return isFinite(n) ? Math.round(n) : d;
  }
  /**
   * @param {number} n
   * @param {number} lo
   * @param {number} hi
   */
  function _clamp(n, lo, hi) {
    return Math.max(lo, Math.min(hi, n));
  }
  /** @param {string} id */
  function canHalf(id) {
    var def = BLOCKS[id];
    return !!def && def.half !== false && !def.pinnable;
  }
  /**
   * @param {RsBlockDef} def
   * @param {unknown} v
   * @returns {number | undefined}
   */
  function _linesOf(def, v) {
    if (!def.fill || !def.lines) return undefined;
    return _clamp(_int(v, def.lines), def.minLines || 1, def.maxLines || 30);
  }

  /* One cell made whole: a known block, a size it may take, its options,
     its no-evidence rule, its lines. */
  /**
   * @param {RsLegacyCell | null | undefined} raw
   * @returns {RsCell | null}
   */
  function _cleanCell(raw) {
    if (!raw || typeof raw !== 'object') return null;
    var def = BLOCKS[raw.block];
    if (!def) return null;
    /** @type {RsCell} */
    var cell = { block: raw.block, size: raw.size === 'half' && canHalf(raw.block) ? 'half' : 'row' };
    if (raw.options && typeof raw.options === 'object' && !Array.isArray(raw.options)) {
      cell.options = JSON.parse(JSON.stringify(raw.options));
    }
    if (def.noEvidence && (raw.noEvidence === 'hide' || raw.noEvidence === 'show')) cell.noEvidence = raw.noEvidence;
    var lines = _linesOf(def, raw.lines);
    if (lines != null) cell.lines = lines;
    return cell;
  }

  /* ── Migration from the earlier shapes ────────────────────────── */
  /**
   * @param {RsV3} raw
   * @returns {RsV4 & { v: number }}
   */
  function _v3ToPages(raw) {
    /**
     * @param {(RsV3Item | null)[] | undefined} list
     * @returns {RsLegacyRow[]}
     */
    var toRows = function (list) {
      return /** @type {RsLegacyRow[]} */ (
        (list || [])
          .map(function (it) {
            if (!it) return null;
            if (Array.isArray(it.pair)) {
              return {
                cells: it.pair.map(function (q) {
                  return { block: q.block, span: 6 };
                }),
              };
            }
            /** @type {RsLegacyCell} */
            var cell = { block: it.block, span: 12 };
            if (it.room && it.room.lines) {
              cell.height = 'fixed';
              cell.lines = it.room.lines;
            }
            return { cells: [cell] };
          })
          .filter(Boolean)
      );
    };
    /** @type {string | null} */
    var pinned = null;
    (raw.front || []).concat(raw.back || []).forEach(function (it) {
      if (it && it.pinned) pinned = it.block;
    });
    return {
      v: 4,
      id: raw.id,
      name: raw.name,
      type: raw.type,
      pinned: pinned,
      pages: [{ rows: toRows(raw.front) }, { rows: toRows(raw.back) }],
    };
  }
  /* A v4 row's spans, made to add up to 12 as v4 did (12; 6+6; 8+4; 4+8;
     4+4+4). */
  /**
   * @param {RsLegacyCell[]} cells
   * @returns {number[]}
   */
  function _rowSpans(cells) {
    var spans = cells.map(function (c) {
      return [12, 8, 6, 4].indexOf(Number(c.span)) >= 0 ? Number(c.span) : 12;
    });
    var sum = spans.reduce(function (a, s) {
      return a + s;
    }, 0);
    if (sum === 12) return spans;
    if (cells.length === 1) return [12];
    if (cells.length === 2) return [6, 6];
    return [4, 4, 4];
  }
  /* A v4 cell's room in grid rows: its lines for the comment, response and
     text blocks (the comment held 8 unless set to Fit Content). */
  /**
   * @param {RsLegacyCell} c
   * @returns {number}
   */
  function _v4Rows(c) {
    var lines = Number(c.lines);
    if (BLOCKS[c.block].fill && c.height === 'fixed' && lines >= 1)
      return Math.ceil((lines * LINE_PX + BOX_PX) / ROW_PX);
    if (c.block === 'teacher-narrative' && c.height !== 'fit') return Math.ceil((8 * LINE_PX + BOX_PX) / ROW_PX);
    return 8;
  }
  /* v4 (pages of rows of cells with spans) to v5: each row's cells side by
     side at the row's running y, x and w from the spans. */
  /**
   * @param {RsV4} base
   * @returns {RsV5 & { v: number }}
   */
  function _v4ToV5(base) {
    /** @type {Record<string, boolean>} */
    var seen = {};
    var pages = base.pages.map(function (pg) {
      var y = 0;
      /** @type {RsV5Block[]} */
      var blocks = [];
      ((pg && pg.rows) || []).forEach(function (row) {
        var cells = ((row && row.cells) || [])
          .filter(function (c) {
            if (!c || !BLOCKS[c.block] || seen[c.block]) return false;
            seen[c.block] = true;
            return true;
          })
          .slice(0, 3);
        if (!cells.length) return;
        var spans = _rowSpans(cells);
        var x = 0;
        var rowH = 0;
        cells.forEach(function (c, i) {
          var h = _v4Rows(c);
          /** @type {RsV5Block} */
          var b = { block: c.block, x: x, y: y, w: spans[i], h: h };
          if (c.options) b.options = c.options;
          if (c.noEvidence) b.noEvidence = c.noEvidence;
          blocks.push(b);
          x += spans[i];
          rowH = Math.max(rowH, h);
        });
        y += rowH;
      });
      return { blocks: blocks };
    });
    return {
      v: 5,
      id: base.id,
      name: base.name,
      type: base.type,
      pages: pages,
      pinned: base.pinned,
      perStudent: base.perStudent,
    };
  }
  /* v5 (pages of rectangles on a 12-column grid) to v6: each page's blocks
     in (row, column) order become rows; two blocks that start on the same
     grid row, each at most half the page wide and each allowed Side by
     Side, become a pair; a lone block at most half wide that may go Side
     by Side keeps that width. A fill block's rows become lines. */
  /**
   * @param {RsV5} base
   * @returns {RsSaved}
   */
  function _v5ToV6(base) {
    var sides = (base.pages || []).map(function (pg) {
      var blocks = ((pg && pg.blocks) || [])
        .filter(function (b) {
          return b && BLOCKS[b.block];
        })
        .slice()
        .sort(function (a, b) {
          if (a.block === 'header' || b.block === 'header') return a.block === 'header' ? -1 : 1;
          return (Number(a.y) || 0) - (Number(b.y) || 0) || (Number(a.x) || 0) - (Number(b.x) || 0);
        });
      /** @type {RsRow[]} */
      var rows = [];
      for (var i = 0; i < blocks.length; i++) {
        var a = blocks[i];
        var cell = _fromV5Block(a);
        var b = blocks[i + 1];
        if (
          b &&
          Number(b.y) === Number(a.y) &&
          Number(a.w) <= 6 &&
          Number(b.w) <= 6 &&
          canHalf(a.block) &&
          canHalf(b.block)
        ) {
          cell.size = 'half';
          var other = _fromV5Block(b);
          other.size = 'half';
          rows.push({ cells: [cell, other] });
          i++;
        } else {
          cell.size = Number(a.w) <= 6 && canHalf(a.block) ? 'half' : 'row';
          rows.push({ cells: [cell] });
        }
      }
      return { rows: rows };
    });
    return {
      v: 6,
      id: base.id,
      name: base.name,
      type: base.type,
      sides: sides,
      pinned: base.pinned,
      perStudent: base.perStudent,
    };
  }
  /**
   * @param {RsV5Block} b
   * @returns {RsCell}
   */
  function _fromV5Block(b) {
    var def = BLOCKS[b.block];
    /** @type {RsCell} */
    var cell = { block: b.block, size: 'row' };
    if (b.options) cell.options = b.options;
    if (b.noEvidence) cell.noEvidence = b.noEvidence;
    if (def.fill && def.lines && b.h != null) {
      cell.lines = _linesOf(def, Math.round((Number(b.h) * ROW_PX - BOX_PX) / LINE_PX));
    }
    return cell;
  }

  /* A saved form (any version, any hand) made whole: known blocks only, no
     block twice, sizes a block may take, the letterhead first on the first
     side, at most one pinned block and it last on its side at Row width,
     at least one side. Empty sides stay: the teacher gave them. v5 (the
     page grid), v4 (rows of cells with spans), v3 (front/back lists with
     pairs) and the old presets ({preset, blocks}) migrate here; nothing
     saved is lost. Absent → the Report Card. */
  /**
   * @param {RsSaved | null | undefined} [raw]
   * @returns {RsForm}
   */
  function normalizeForm(raw) {
    /** @type {RsSaved | null} */
    var base = raw && typeof raw === 'object' ? raw : null;
    if (base && !Array.isArray(base.pages) && !Array.isArray(base.sides)) {
      if (Array.isArray(base.front) || Array.isArray(base.back)) base = _v3ToPages(/** @type {RsV3} */ (base));
      else base = null;
    }
    if (!base) base = FORM_REPORT_CARD;
    if (
      Array.isArray(base.pages) &&
      base.pages.some(function (pg) {
        return pg && Array.isArray(pg.rows);
      })
    ) {
      base = _v4ToV5(/** @type {RsV4} */ (base));
    }
    if (!Array.isArray(base.sides)) base = _v5ToV6(/** @type {RsV5} */ (base));
    /** @type {Record<string, boolean>} */
    var seen = {};
    var head = /** @type {RsCell | null} */ (null);
    var sides = /** @type {RsSide[]} */ (base.sides).map(function (sd) {
      /** @type {RsRow[]} */
      var rows = [];
      ((sd && sd.rows) || []).forEach(function (row) {
        var cells = /** @type {RsCell[]} */ (
          ((row && row.cells) || [])
            .map(_cleanCell)
            .filter(
              /** @param {RsCell | null} c */ function (c) {
                if (!c || seen[c.block]) return false;
                seen[c.block] = true;
                if (c.block === 'header') {
                  head = c;
                  return false;
                }
                return true;
              },
            )
            .slice(0, 2)
        );
        if (!cells.length) return;
        if (cells.length === 2) {
          // A pair is two Side by Side blocks; one that can't be goes below.
          if (!canHalf(cells[0].block) || !canHalf(cells[1].block)) {
            cells.forEach(function (c) {
              c.size = canHalf(c.block) && c.size === 'half' ? 'half' : 'row';
              rows.push({ cells: [c] });
            });
            return;
          }
          cells[0].size = 'half';
          cells[1].size = 'half';
        }
        rows.push({ cells: cells });
      });
      return { rows: rows };
    });
    if (!sides.length) sides = [{ rows: [] }];
    /** @type {RsCell} */
    var header = { block: 'header', size: 'row' };
    if (head && head.options) header.options = head.options;
    seen.header = true;
    sides[0].rows.unshift({ cells: [header] });
    var pinned =
      base.pinned && BLOCKS[base.pinned] && BLOCKS[base.pinned].pinnable && seen[base.pinned] ? base.pinned : null;
    if (pinned) {
      // The pinned block is the last row of its side, alone, at Row width.
      sides.forEach(function (sd) {
        var at = -1;
        sd.rows.forEach(function (row, i) {
          if (
            row.cells.some(function (c) {
              return c.block === pinned;
            })
          )
            at = i;
        });
        if (at < 0) return;
        var row = sd.rows.splice(at, 1)[0];
        var rest = row.cells.filter(function (c) {
          return c.block !== pinned;
        });
        if (rest.length) sd.rows.splice(at, 0, { cells: rest });
        var cell = /** @type {RsCell} */ (
          row.cells.find(function (c) {
            return c.block === pinned;
          })
        );
        cell.size = 'row';
        sd.rows.push({ cells: [cell] });
      });
    }
    /** @type {Record<string, { hide: string[] }>} */
    var per = {};
    if (base.perStudent && typeof base.perStudent === 'object') {
      Object.keys(base.perStudent).forEach(function (sid) {
        var e = /** @type {NonNullable<RsSaved['perStudent']>} */ (/** @type {RsSaved} */ (base).perStudent)[sid];
        var hide = Array.isArray(e && e.hide)
          ? /** @type {string[]} */ (e.hide).filter(function (id) {
              return BLOCKS[id] && id !== 'header';
            })
          : [];
        if (hide.length) per[sid] = { hide: hide };
      });
    }
    /** @type {RsForm} */
    var out = {
      v: 6,
      id: base.id || 'report-card',
      name: base.name || 'Report Card',
      type: base.type === 'compact' ? 'compact' : 'standard',
      sides: sides,
      pinned: pinned,
      perStudent: per,
    };
    // Front Only remembered the side each folded block came from, so Front
    // and Back could put it back. Only a one-sided form keeps it.
    if (sides.length === 1 && base.folded && typeof base.folded === 'object') {
      /** @type {Record<string, number>} */
      var folded = {};
      Object.keys(base.folded).forEach(function (id) {
        var at = Number(/** @type {Record<string, unknown>} */ (/** @type {RsSaved} */ (base).folded)[id]);
        if (seen[id] && id !== 'header' && at >= 1 && at === Math.floor(at)) folded[id] = at;
      });
      if (Object.keys(folded).length) out.folded = folded;
    }
    return out;
  }

  /* The class's saved form, or, without one, the name and Assignment
     Grades (page-reports.js _readSaved). */
  /**
   * @param {{ form?: RsSaved } | null | undefined} reportConfig
   * @returns {RsForm}
   */
  function formFor(reportConfig) {
    if (reportConfig && reportConfig.form) return normalizeForm(reportConfig.form);
    return normalizeForm(FORM_DEFAULT);
  }

  /* ── Reading the form ─────────────────────────────────────────── */
  /**
   * @param {RsForm} f
   * @param {string} sid
   * @returns {string[]}
   */
  function hiddenFor(f, sid) {
    var e = f.perStudent && f.perStudent[sid];
    return e && e.hide ? e.hide.slice() : [];
  }

  /** @param {string} paper */
  function paperSize(paper) {
    return (PAPER[paper] || PAPER.letter).size;
  }
  /* The content column's height on a paper, in px. */
  /** @param {string} paper */
  function sideHeight(paper) {
    var p = PAPER[paper] || PAPER.letter;
    return p.h * PX_PER_IN - PAD_TOP - PAD_BOTTOM;
  }

  /* ── The rows engine (pure) ─────────────────────────────────────
     sides: the form's sides, each a list of rows, each a list of cells
     { id, size, px, rows?, chrome?, pieceH? }: px is the height the student's
     content takes at the cell's width (One Report sends only the parts
     that print something), rows and chrome a table's row heights and the rest of it in
     px; pieceH(start, end), when given, is the measured height of rows
     [start, end) printed as one piece, and is used in place of them. opts: { H (a side's height), gap, pinned (id), head (the px of
     the line naming the student at the top of every side after the
     Front) }. Every side but the Front keeps room for that line, so the
     Front is the only side with the whole height.
     Each side is laid top to bottom: a row takes the taller of its cells
     and sits `gap` under the row before it. The pinned block is docked to
     the bottom of its side, and the gap above it is the side's limit. A
     row that passes the limit, and every row after it on that side, moves
     to a continued side inserted after it (for this student only).
     Tables (a part with rows) go on side by side instead, so no side is
     left with room a row would have filled: one that does not fit the
     room left here starts where it is, with as many of its rows as that
     room holds, and goes on onto the next side of the form, then past
     the last side onto continued sides. A row is never cut, and each part
     repeats the table's title. Anything else taller than a side is held
     back and printed after the report, alone and over. Returns { sides:
     [{ rows: [{ y, h, cells: [{ id, size, h, part? }], carried? }],
     pinned?, passed?, kind: 'side' | 'continued' | 'after', from, head }],
     after: [id], continued: [id], over }; head is true on every side but
     the Front. A row is carried when it belongs to an earlier side of the
     form, or is a table's second or later part; a side is passed when the rest of it went on to the
     next side of the form. */
  /**
   * @param {RsPackCell[][][]} sides
   * @param {RsPackOpts} opts
   * @returns {RsPacked}
   */
  function pack(sides, opts) {
    var H = opts.H;
    var gap = opts.gap != null ? opts.gap : GAP;
    /** @type {RsPackSide[]} */
    var out = [];
    /** @type {RsPackCell[]} */
    var after = [];
    /** @type {string[]} */
    var continued = [];
    var over = false;
    var top = opts.head ? opts.head + gap : 0;
    var full = H - top;
    /**
     * @param {RsPackCell[]} cells
     * @param {number} from
     * @returns {RsQueuedRow}
     */
    var rowOf = function (cells, from) {
      var h = Math.max.apply(
        null,
        [0].concat(
          cells.map(function (c) {
            return c.px;
          }),
        ),
      );
      return { h: h, cells: cells, from: from };
    };
    /**
     * @param {RsPackCell} c
     * @returns {c is RsPackTable}
     */
    var isTable = function (c) {
      return !!c.rows && c.rows.length > 1;
    };
    // The height of a table's rows [start, end) as one piece: what the
    // cell says it is (pieceH, measured: a piece's own heading, and what
    // prints only with the first or the last rows, differ piece to piece),
    // else its rows and the rest of it.
    /**
     * @param {RsPackTable} c
     * @param {number} start
     * @param {number} end
     * @returns {number}
     */
    var pieceH = function (c, start, end) {
      if (c.pieceH) return c.pieceH(start, end);
      var used = 0;
      for (var k = start; k < end; k++) used += c.rows[k];
      return c.chrome + used;
    };
    // How many rows from `start` a piece no taller than `room` holds.
    /**
     * @param {RsPackTable} c
     * @param {number} start
     * @param {number} room
     * @returns {number}
     */
    var fitRows = function (c, start, room) {
      var n = c.rows.length - start;
      if (!c.pieceH) {
        var take = 0;
        var used = c.chrome;
        while (take < n && used + c.rows[start + take] <= room) {
          used += c.rows[start + take];
          take++;
        }
        return take;
      }
      // Measured pieces: all that is left, else the most that fit, found
      // in a few measures.
      if (pieceH(c, start, start + n) <= room) return n;
      var lo = 0;
      var hi = n - 1;
      while (lo < hi) {
        var mid = (lo + hi + 1) >> 1;
        if (pieceH(c, start, start + mid) <= room) lo = mid;
        else hi = mid - 1;
      }
      return lo;
    };
    // What a side of the form passes on to the next: the rest of a table
    // it began and the rows after it.
    /** @type {(RsQueuedRow | RsQueuedResume)[]} */
    var carry = [];
    sides.forEach(function (rows, s) {
      var pin = /** @type {RsQueuedRow | null} */ (null);
      var queue = carry;
      carry = [];
      rows.forEach(function (cells) {
        var r = rowOf(cells, s);
        if (
          cells.some(function (c) {
            return c.id === opts.pinned;
          })
        )
          pin = r;
        else queue.push(r);
      });
      var limit = H;
      /** @type {RsPackSide} */
      var side = { rows: [], kind: 'side', from: s, head: s > 0 };
      out.push(side);
      if (pin) {
        var cap = s > 0 ? full : H;
        var ph = Math.min(pin.h, cap);
        if (pin.h > cap) over = true;
        limit = Math.max(0, H - ph - gap);
        side.pinned = { id: pin.cells[0].id, size: 'row', h: ph, y: H - ph };
      }
      /** @type {RsPackSide} */
      var cur = side;
      var y = s > 0 ? top : 0;
      var y0 = y;
      var last = s + 1 >= sides.length;
      // The rest of this side continues on a side of its own, for this
      // student.
      var turn = function () {
        cur = { rows: [], kind: 'continued', from: s, head: true };
        out.push(cur);
        y = y0 = top;
      };
      /**
       * @param {RsPlacedCell[]} cells
       * @param {number} h
       * @param {number} from
       */
      var place = function (cells, h, from) {
        /** @type {RsPackRow} */
        var row = { y: y, h: h, cells: cells };
        var carried =
          from !== s ||
          cells.some(function (c) {
            return c.part && c.part.start > 0;
          });
        if (carried) row.carried = true;
        if (cur !== side || carried) {
          cells.forEach(function (c) {
            if (continued.indexOf(c.id) < 0) continued.push(c.id);
          });
        }
        cur.rows.push(row);
        y += h + gap;
      };
      // A table taller than a side, from its row `start`: as many rows as
      // the room left here holds (at least one where nothing is above it),
      // then the next side. Returns the row it stops at when the next side
      // of the form takes the rest, or the table's length when it is done.
      /**
       * @param {RsPackTable} c
       * @param {number} start
       * @param {number} from
       * @returns {number}
       */
      var flow = function (c, start, from) {
        while (start < c.rows.length) {
          var lim = cur === side ? limit : H;
          var take = fitRows(c, start, lim - y - 1);
          // A page never ends on a row kept with the one under it (a heading).
          while (take > 1 && start + take < c.rows.length && c.keep && c.keep[start + take - 1]) take--;
          // Only a heading fits here: it goes on with its rows.
          if (take === 1 && start + 1 < c.rows.length && c.keep && c.keep[start] && (y > y0 || lim < H)) take = 0;
          if (!take) {
            if (y > y0 || lim < H) {
              // No room for a row here: the next side.
              if (!last) return start;
              turn();
              continue;
            }
            // One row taller than a whole side: alone, and over.
            take = 1;
            over = true;
          }
          var h = Math.min(H - y, pieceH(c, start, start + take));
          place([{ id: c.id, size: c.size, h: h, part: { start: start, end: start + take } }], h, from);
          start += take;
          if (start < c.rows.length) {
            if (!last) return start;
            turn();
          }
        }
        return start;
      };
      for (var i = 0; i < queue.length; i++) {
        /** @type {RsQueuedRow | RsQueuedResume | null} */
        var r = queue[i];
        if (r.resume) {
          // A table begun on an earlier side goes on at the top of this one.
          var at = flow(r.resume, r.start, r.from);
          if (at < r.resume.rows.length) {
            carry = /** @type {(RsQueuedRow | RsQueuedResume)[]} */ ([
              { resume: r.resume, start: at, from: r.from },
            ]).concat(queue.slice(i + 1));
            break;
          }
          continue;
        }
        // Fits a side: under the line, or where it is on the Front.
        /** @param {number} h */
        var fits = function (h) {
          return h <= full || (cur === side && s === 0 && y + h <= limit);
        };
        var from = r.from;
        /** @type {RsPackTable[]} */
        var tables = [];
        if (!fits(r.h)) {
          // Taller than a whole side. A table starts here and goes on side
          // by side; anything else prints after the report. A short partner
          // stays where it is, alone in the row, above the table.
          /** @type {RsPackCell[]} */
          var short = [];
          r.cells.forEach(function (c) {
            if (fits(c.px)) short.push(c);
            else if (isTable(c)) tables.push(c);
            else after.push(c);
          });
          r = short.length ? rowOf(short, from) : null;
        }
        var lim = cur === side ? limit : H;
        var lone = !!r && r.cells.length === 1 && isTable(r.cells[0]);
        if (lone && y + /** @type {RsQueuedRow} */ (r).h > lim && (y > y0 || cur === side)) {
          // A table that does not fit the room left here starts where it is
          // and goes on, so no side ends with room a row would have filled
          // (One Report, DECISIONS "One Report" 2026-11-12, Parts flow).
          tables.push(/** @type {RsPackTable} */ (/** @type {RsQueuedRow} */ (r).cells[0]));
          r = null;
        }
        if (r) {
          // (A side with only a docked block above the limit continues
          // too: nothing fits above the block.)
          if (y + r.h > lim && (y > y0 || cur === side)) turn();
          place(
            r.cells.map(function (c) {
              return { id: c.id, size: c.size, h: /** @type {RsQueuedRow} */ (r).h };
            }),
            r.h,
            from,
          );
        }
        for (var t = 0; t < tables.length && !carry.length; t++) {
          var stop = flow(tables[t], 0, from);
          if (stop < tables[t].rows.length) {
            carry = /** @type {(RsQueuedRow | RsQueuedResume)[]} */ ([{ resume: tables[t], start: stop, from: from }])
              .concat(
                tables.slice(t + 1).map(function (c) {
                  return { resume: c, start: 0, from: from };
                }),
              )
              .concat(queue.slice(i + 1));
          }
        }
        if (carry.length) break;
      }
      // What follows goes on the next side, so nothing more fits on this one.
      if (carry.length) side.passed = true;
    });
    // After the report: each held block alone on a side of its own.
    after.forEach(function (c) {
      over = true;
      out.push({
        rows: [{ y: top, h: full, cells: [{ id: c.id, size: 'row', h: full }] }],
        kind: 'after',
        from: null,
        head: true,
      });
    });
    return {
      sides: out,
      after: after.map(function (c) {
        return c.id;
      }),
      continued: continued,
      over: over,
    };
  }

  /* Ruled lines, one bordered element a line, in a layer that takes no
     room: the box is as tall as the page gives it, and the lines past its
     foot are clipped. Not a background pattern: Chrome's print engine
     dropped most of its one-pixel stripes, and the lines did not print
     (Colin, 2026-11-25). Enough lines for a whole Legal side. */
  var RULED_LINES =
    '<div class="report-ruled-lines">' + new Array(65).join('<div class="report-line"></div>') + '</div>';
  /* A comment box with ruled lines for a student with no comment yet. */
  /** @param {number | string | undefined} lines */
  function _emptyCommentBox(lines) {
    var n = Math.max(1, Number(lines) || /** @type {number} */ (BLOCKS['teacher-narrative'].lines));
    return (
      '<div class="report-block-box report-comment-box"><div class="report-block-title">Teacher Comment</div>' +
      '<div class="report-ruled report-ruled-fill report-ruled-empty" style="height:' +
      n * LINE_PX +
      'px">' +
      RULED_LINES +
      '</div></div>'
    );
  }
  /* A copy issued before Nov 25 saved its writing boxes empty (the lines
     were their background, and most did not print). Before it is shown or
     printed again, each empty box gets its lines as elements: what the
     copy says is unchanged. */
  /** @param {ParentNode} root */
  function ruleOldCopy(root) {
    /**
     * @param {HTMLElement} box
     * @param {number} n
     */
    var lines = function (box, n) {
      for (var i = 0; i < n; i++) {
        var line = document.createElement('div');
        line.className = 'report-line';
        box.appendChild(line);
      }
      return box;
    };
    Array.prototype.forEach.call(
      root.querySelectorAll('.report-write-lines:empty'),
      function (/** @type {HTMLElement} */ box) {
        lines(box, Math.max(1, Math.round((parseFloat(box.style.height) || 78) / 26)));
      },
    );
    Array.prototype.forEach.call(
      root.querySelectorAll('.report-ruled:empty'),
      function (/** @type {HTMLElement} */ box) {
        var layer = document.createElement('div');
        layer.className = 'report-ruled-lines';
        box.appendChild(lines(layer, 64));
      },
    );
  }
  /* Ruled lines into the room a text block leaves. */
  /** @param {string} html */
  function _withRuled(html) {
    return html.replace(/<\/div>\s*$/, '<div class="report-ruled report-ruled-fill">' + RULED_LINES + '</div></div>');
  }

  /* A cell's options with the registry's defaults filled in, plus its
     no-evidence rule, its lines and its size, as the renderer reads them.
     An option whose default is 'auto' takes the class's value from `autos`
     ({ key: value }) when given, else stays 'auto' for the renderer. */
  /**
   * @param {RsCell} cell
   * @param {Record<string, unknown>} [autos]
   * @returns {RsOptionsOut}
   */
  function optionsFor(cell, autos) {
    var def = /** @type {RsBlockDef} */ (BLOCKS[cell.block] || {});
    var out = /** @type {RsOptionsOut} */ ({});
    (def.options || []).forEach(function (o) {
      out[o.key] = o.def;
    });
    Object.keys(cell.options || {}).forEach(function (k) {
      out[k] = /** @type {Record<string, unknown>} */ (cell.options)[k];
    });
    if (autos) {
      Object.keys(out).forEach(function (k) {
        if (out[k] === 'auto' && k in autos) out[k] = autos[k];
      });
    }
    if (def.noEvidence) out.noEvidence = cell.noEvidence === 'hide' ? 'hide' : 'show';
    if (def.fill && def.lines) out.lines = cell.lines != null ? cell.lines : def.lines;
    out.size = cell.size === 'half' ? 'half' : 'row';
    return out;
  }

  /**
   * @param {RsCell} cell
   * @param {string} cid
   * @param {FvStudent} student
   * @param {ReportBlockCtx} ctx
   * @returns {string}
   */
  function _cellHtml(cell, cid, student, ctx) {
    var html = ReportBlocks.renderReportBlock(cell.block, cid, student, ctx, optionsFor(cell));
    if (cell.block === 'teacher-narrative' && !html) return _emptyCommentBox(optionsFor(cell).lines);
    if (html && cell.block === 'text-block') html = _withRuled(html);
    return html;
  }

  /* ── Measuring ──────────────────────────────────────────────── */
  /* The off-screen sheet a part is measured in, in the standard type One
     Report prints in. */
  /**
   * @param {HTMLElement} host
   * @param {number} contentW
   */
  function _stage(host, contentW) {
    var st = document.createElement('div');
    // one-flat: measured in the look One Report's sheets print in (reports.css).
    st.className = 'report-sheet report-sheet-measure one-flat';
    st.setAttribute('aria-hidden', 'true');
    st.style.cssText =
      'position:absolute;left:-10000px;top:0;width:' +
      contentW +
      'px;height:auto;min-height:0;padding:0;margin:0;box-shadow:none;display:block;visibility:hidden;overflow:visible';
    host.appendChild(st);
    return st;
  }

  /** @param {string} size */
  function cellWidth(size) {
    return size === 'half' ? HALF_W : ROW_W;
  }

  /* ── Preview ────────────────────────────────────────────────── */
  /**
   * @param {HTMLElement} preview
   * @param {string} paper
   */
  function _applyZoom(preview, paper) {
    var p = PAPER[paper] || PAPER.letter;
    var sheetW = p.w * PX_PER_IN;
    var avail = Math.max(320, preview.clientWidth - 56);
    var z = Math.min(1, avail / sheetW);
    preview.style.setProperty('--sheet-zoom', String(Math.round(z * 1000) / 1000));
  }

  /** @param {string} paper */
  function _setPageStyle(paper) {
    var style = document.getElementById(PAGE_STYLE_ID);
    if (!style) {
      style = document.createElement('style');
      style.id = PAGE_STYLE_ID;
      document.head.appendChild(style);
    }
    // Sheets carry their own padding, so the page itself has none.
    style.textContent = '@media print { @page { size: ' + paperSize(paper) + '; margin: 0; } }';
  }

  function clearPageStyle() {
    var style = document.getElementById(PAGE_STYLE_ID);
    if (style) style.remove();
  }

  /**
   * @param {FvStudent[]} students
   * @returns {RsSummary}
   */
  function _summary(students) {
    return {
      students: students.length,
      sheets: 0,
      pages: 0,
      continued: [],
      over: [],
      noComment: [],
      noAttendance: [],
      perStudent: {},
    };
  }
  /**
   * @param {RsSummary} summary
   * @param {FvStudent} st
   * @param {RsLaid} r
   * @returns {RsStudentFit}
   */
  function _count(summary, st, r) {
    summary.sheets += r.sheets;
    summary.pages += r.sheets * 2;
    if (r.sheets > 1) summary.continued.push(fullName(st));
    if (r.over) summary.over.push(fullName(st));
    if (r.noComment) summary.noComment.push(fullName(st));
    if (r.noAttendance) summary.noAttendance.push(fullName(st));
    summary.perStudent[st.id] = {
      sheets: r.sheets,
      sides: r.sides,
      over: r.over,
      feedbackOver: !!r.feedbackOver,
      gradeOver: !!r.gradeOver,
      continued: r.continued,
      after: r.after,
      badge: r.badge,
      noComment: r.noComment,
      noAttendance: r.noAttendance,
      name: fullName(st),
      used: r.used,
      free: r.free,
    };
    return summary.perStudent[st.id];
  }

  /* Renders every student's sheets into `preview`. Returns a summary
     { students, sheets, pages, continued: [names], over: [names],
     noComment: [names], perStudent }. opts.layout lays out one student
     (One Report's, ReportOne.layoutWith). */
  /**
   * @param {RsPreviewOpts} opts
   * @returns {RsSummary}
   */
  function renderPreview(opts) {
    var preview = opts.preview;
    var paper = PAPER[opts.paper] ? opts.paper : 'letter';
    var lay = opts.layout;
    var stage = _stage(document.body, ROW_W); // as classSummary: measured inside the old preview, a class took 8 s
    var summary = _summary(opts.students);
    summary.sideHeight = sideHeight(paper);
    var html = opts.students
      .map(function (st) {
        var r = lay(opts.cid, st, opts.ctx, { paper: paper, stage: stage });
        _count(summary, st, r).html = r.html;
        return r.html;
      })
      .join('');
    stage.remove();
    // html-safe: the students' renders from opts.layout (ReportOne.layoutStudent): ids and names esc()'d, cells from ReportBlocks.renderReportBlock
    preview.innerHTML = html;
    preview.classList.add('report-sheets-on');
    _applyZoom(preview, paper);
    _setPageStyle(paper);
    return summary;
  }

  /* The class laid out, without rendering: the same
     summary renderPreview returns, minus the HTML. For the fit line while
     one student is on screen. opts.layout as renderPreview. */
  /**
   * @param {string} cid
   * @param {FvStudent[]} students
   * @param {ReportBlockCtx} ctx
   * @param {RsSummaryOpts} [opts]
   * @returns {RsSummary}
   */
  function classSummary(cid, students, ctx, opts) {
    opts = /** @type {RsSummaryOpts} */ (opts || {});
    var paper = PAPER[opts.paper] ? opts.paper : 'letter';
    var lay = opts.layout;
    var stage = _stage(document.body, ROW_W);
    var summary = _summary(students);
    try {
      summary.sideHeight = sideHeight(paper);
      students.forEach(function (st) {
        var r = lay(cid, st, ctx, { paper: paper, stage: stage });
        _count(summary, st, r).hash = ReportIssuesHash(r.html);
      });
    } finally {
      stage.remove();
    }
    return summary;
  }
  /** @param {string} html */
  function ReportIssuesHash(html) {
    return typeof ReportIssues !== 'undefined' && ReportIssues.hash ? ReportIssues.hash(html) : '';
  }

  /* classSummary in small pieces, so the click that asked for it ends at
     once: each piece lays out students until about 8 ms have passed (one
     at least), and the next piece is a task of its own. The
     summary is the one classSummary gives. opts as classSummary, and:
       run(fn)    runs each piece (in the page's set of scores)
       alive()    false stops the run before the next piece
       done(s)    the summary, or null when a layout throws
     Returns a function that stops the run. */
  // A task of its own, not requestIdleCallback: a background or headless
  // tab may give no idle time until its timeout, and the class would take
  // seconds. Clicks and keys still run between pieces.
  /** @param {() => void} fn */
  var _idle = function (fn) {
    var id = setTimeout(fn, 0);
    return function () {
      clearTimeout(id);
    };
  };
  /**
   * @param {string} cid
   * @param {FvStudent[]} students
   * @param {ReportBlockCtx} ctx
   * @param {RsLaterOpts} opts
   * @returns {() => void}
   */
  function classSummaryLater(cid, students, ctx, opts) {
    var paper = PAPER[opts.paper] ? opts.paper : 'letter';
    var lay = opts.layout;
    var run =
      opts.run ||
      function (fn) {
        return fn();
      };
    /** @type {RsLaid[]} */
    var made = [];
    var cancel = /** @type {(() => void) | null} */ (null);
    var stopped = false;
    var piece = function () {
      var stage = _stage(document.body, ROW_W);
      var t0 = performance.now(); // not Date.now: a date held still made one long piece of the whole class
      try {
        do {
          var st = students[made.length];
          var r = lay(cid, st, ctx, { paper: paper, stage: stage });
          if (r.hash === undefined) r.hash = ReportIssuesHash(r.html);
          made.push(r);
        } while (made.length < students.length && performance.now() - t0 < 8);
      } finally {
        stage.remove();
      }
    };
    var next = function () {
      cancel = null;
      if (stopped || !opts.alive()) return;
      try {
        if (made.length < students.length) run(piece);
      } catch (e) {
        opts.done(null);
        return;
      }
      if (made.length < students.length) {
        cancel = _idle(next);
        return;
      }
      var summary = _summary(students);
      summary.sideHeight = sideHeight(paper);
      students.forEach(function (st, i) {
        _count(summary, st, made[i]).hash = made[i].hash;
      });
      opts.done(summary);
    };
    cancel = _idle(next);
    return function () {
      stopped = true;
      if (cancel) cancel();
    };
  }

  /* A student's laid-out report, kept by what it was drawn from, so a
     change to one student lays out only that student again, and a change
     put back finds its layout kept. keyOf(student) names everything the
     layout reads; `keep` layouts per student, the newest kept. */
  /** @param {number} [keep] */
  function keeper(keep) {
    /** @type {Record<string, RsKept[]>} */
    var kept = {};
    return {
      /**
       * @param {RsLayoutFn} lay
       * @param {(st: FvStudent) => string} keyOf
       * @returns {RsLayoutFn}
       */
      layout: function (lay, keyOf) {
        return function (cid, st, ctx, o) {
          var key = keyOf(st);
          var list = kept[st.id] || (kept[st.id] = []);
          for (var i = 0; i < list.length; i++) if (list[i].key === key) return list[i].r;
          var r = lay(cid, st, ctx, o);
          list.unshift({ key: key, r: r });
          if (list.length > (keep || 4)) list.pop();
          return r;
        };
      },
      clear: function () {
        kept = {};
      },
    };
  }

  /* The Reports page's kept layouts: the canvas's ('sheet') and the class
     fit's ('fit', measured off the canvas), and the fit's run. now() gives
     what every student's report reads: { cid, ctx, paper, set, model, day }.
     A student's key is that, their own changes (model.perStudent[sid]),
     their record, and the count of changes of data: dirty() for the
     class, dirty(sid) for one student. */
  /** @param {() => RsNow} now */
  function keptLayouts(now) {
    /** @type {Record<string, ReturnType<typeof keeper>>} */
    var kept = { sheet: keeper(), fit: keeper() };
    /** @type {Record<string, number>} */
    var gen = { all: 0 };
    var stop = /** @type {(() => void) | null} */ (null);
    /** @param {string} where */
    var keyOf = function (where) {
      var n = now();
      var cls = Object.assign({}, n.model, { perStudent: 0 });
      var base = [n.cid, JSON.stringify(n.ctx), n.paper, n.set, JSON.stringify(cls), n.day, gen.all, where].join('|');
      return /** @param {FvStudent} st */ function (st) {
        return [base, JSON.stringify(n.model.perStudent[st.id] || 0), JSON.stringify(st), gen[st.id] || 0].join('|');
      };
    };
    return {
      /**
       * @param {string} which
       * @param {RsLayoutFn} lay
       * @param {string} where
       */
      layout: function (which, lay, where) {
        return kept[which].layout(lay, keyOf(which + '|' + where));
      },
      /** @param {string} [sid] */
      dirty: function (sid) {
        if (sid != null) {
          gen[sid] = (gen[sid] || 0) + 1;
          return;
        }
        gen.all++;
        kept.sheet.clear();
        kept.fit.clear();
      },
      // The class's data may have changed (a full redraw): nothing kept is
      // used again. True while a fit is running: it must start again.
      changed: function () {
        gen.all++;
        return !!stop;
      },
      /* classSummaryLater over the kept layouts (run, alive and done as
         its opts); a new fit, or a change of the class's data, stops the
         last one. */
      /**
       * @param {FvStudent[]} students
       * @param {RsLayoutFn} lay
       * @param {(fn: () => void) => unknown} run
       * @param {() => boolean} alive
       * @param {(summary: RsSummary | null) => void} done
       */
      fit: function (students, lay, run, alive, done) {
        if (stop) stop();
        var n = now();
        var at = gen.all;
        stop = classSummaryLater(n.cid, students, n.ctx, {
          paper: n.paper,
          layout: this.layout('fit', lay, ''),
          run: run,
          alive: function () {
            return at === gen.all && alive();
          },
          done: function (summary) {
            stop = null;
            done(summary);
          },
        });
      },
    };
  }

  return {
    GAP: GAP,
    form: form,
    BLOCKS: BLOCKS,
    canHalf: canHalf,
    normalizeForm: normalizeForm,
    optionsFor: optionsFor,
    formFor: formFor,
    hiddenFor: hiddenFor,
    pack: pack,
    sideHeight: sideHeight,
    cellWidth: cellWidth,
    classSummary: classSummary,
    classSummaryLater: classSummaryLater,
    keeper: keeper,
    keptLayouts: keptLayouts,
    paperSize: paperSize,
    renderPreview: renderPreview,
    ruleOldCopy: ruleOldCopy,
    clearPageStyle: clearPageStyle,
    setPageStyle: _setPageStyle,
    // One Report (report-one.js) lays its own cells out with these.
    one: {
      PAPER: PAPER,
      cellHtml: _cellHtml,
    },
  };
})();

window.ReportSheets = ReportSheets; // bridge until the classic files that read it import it

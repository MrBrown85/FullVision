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

  /* One ruled line, from reports.css (.report-ruled repeats every 22px). */
  const LINE_PX = 22;
  /* A v5 (grid) form's rows were 20px; a comment box's chrome about 40px. */
  const ROW_PX = 20;
  const BOX_PX = 40;

  function _c(block: string, size?: string, extra?: Partial<RsCell>): RsCell {
    const cell: RsCell = { block: block, size: size || 'row' };
    if (extra)
      Object.keys(extra).forEach(function (k) {
        cell[k] = extra[k];
      });
    return cell;
  }
  function _row(...cells: RsCell[]): RsRow {
    return { cells: cells };
  }
  /* The Report Card starter, from the audit canvas. */
  const FORM_REPORT_CARD: RsForm = {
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

  /* Every block a form can hold. Labels, the palette group and the options
     a block offers live here, not in the saved form. `half: false` keeps a
     block at Row width (the letterhead, the two reflection forms). `fill`
     blocks rule lines into the room their box leaves and take `lines` of
     writing room (`minLines`..`maxLines`); `table` blocks are cut at their
     rows when they print after the report. A `retired` block is left out
     of the palette; a saved layout that has one keeps it. An option's
     `choices` are numbers or { v, label }; a `text` option is a line the
     teacher writes. */
  const BLOCKS: Record<string, RsBlockDef> = {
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

  function _int(v: unknown, d: number): number {
    const n = v == null || v === '' ? NaN : Number(v);
    return isFinite(n) ? Math.round(n) : d;
  }
  function _clamp(n: number, lo: number, hi: number) {
    return Math.max(lo, Math.min(hi, n));
  }
  function canHalf(id: string) {
    const def = BLOCKS[id];
    return !!def && def.half !== false && !def.pinnable;
  }
  function _linesOf(def: RsBlockDef, v: unknown): number | undefined {
    if (!def.fill || !def.lines) return undefined;
    return _clamp(_int(v, def.lines), def.minLines || 1, def.maxLines || 30);
  }

  /* One cell made whole: a known block, a size it may take, its options,
     its no-evidence rule, its lines. */
  function _cleanCell(raw: RsLegacyCell | null | undefined): RsCell | null {
    if (!raw || typeof raw !== 'object') return null;
    const def = BLOCKS[raw.block];
    if (!def) return null;
    const cell: RsCell = { block: raw.block, size: raw.size === 'half' && canHalf(raw.block) ? 'half' : 'row' };
    if (raw.options && typeof raw.options === 'object' && !Array.isArray(raw.options)) {
      cell.options = JSON.parse(JSON.stringify(raw.options));
    }
    if (def.noEvidence && (raw.noEvidence === 'hide' || raw.noEvidence === 'show')) cell.noEvidence = raw.noEvidence;
    const lines = _linesOf(def, raw.lines);
    if (lines != null) cell.lines = lines;
    return cell;
  }

  /* ── Migration from the earlier shapes ────────────────────────── */
  function _v3ToPages(raw: RsV3): RsV4 & { v: number } {
    const toRows = function (list: (RsV3Item | null)[] | undefined): RsLegacyRow[] {
      return (list || [])
        .map(function (it) {
          if (!it) return null;
          if (Array.isArray(it.pair)) {
            return {
              cells: it.pair.map(function (q) {
                return { block: q.block, span: 6 };
              }),
            };
          }
          const cell: RsLegacyCell = { block: it.block, span: 12 };
          if (it.room && it.room.lines) {
            cell.height = 'fixed';
            cell.lines = it.room.lines;
          }
          return { cells: [cell] };
        })
        .filter(Boolean) as RsLegacyRow[];
    };
    let pinned: string | null = null;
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
  function _rowSpans(cells: RsLegacyCell[]): number[] {
    const spans = cells.map(function (c) {
      return [12, 8, 6, 4].indexOf(Number(c.span)) >= 0 ? Number(c.span) : 12;
    });
    const sum = spans.reduce(function (a, s) {
      return a + s;
    }, 0);
    if (sum === 12) return spans;
    if (cells.length === 1) return [12];
    if (cells.length === 2) return [6, 6];
    return [4, 4, 4];
  }
  /* A v4 cell's room in grid rows: its lines for the comment, response and
     text blocks (the comment held 8 unless set to Fit Content). */
  function _v4Rows(c: RsLegacyCell): number {
    const lines = Number(c.lines);
    if (BLOCKS[c.block].fill && c.height === 'fixed' && lines >= 1)
      return Math.ceil((lines * LINE_PX + BOX_PX) / ROW_PX);
    if (c.block === 'teacher-narrative' && c.height !== 'fit') return Math.ceil((8 * LINE_PX + BOX_PX) / ROW_PX);
    return 8;
  }
  /* v4 (pages of rows of cells with spans) to v5: each row's cells side by
     side at the row's running y, x and w from the spans. */
  function _v4ToV5(base: RsV4): RsV5 & { v: number } {
    const seen: Record<string, boolean> = {};
    const pages = base.pages.map(function (pg) {
      let y = 0;
      const blocks: RsV5Block[] = [];
      ((pg && pg.rows) || []).forEach(function (row) {
        const cells = ((row && row.cells) || [])
          .filter(function (c) {
            if (!c || !BLOCKS[c.block] || seen[c.block]) return false;
            seen[c.block] = true;
            return true;
          })
          .slice(0, 3);
        if (!cells.length) return;
        const spans = _rowSpans(cells);
        let x = 0;
        let rowH = 0;
        cells.forEach(function (c, i) {
          const h = _v4Rows(c);
          const b: RsV5Block = { block: c.block, x: x, y: y, w: spans[i], h: h };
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
  function _v5ToV6(base: RsV5): RsSaved {
    const sides = (base.pages || []).map(function (pg) {
      const blocks = ((pg && pg.blocks) || [])
        .filter(function (b) {
          return b && BLOCKS[b.block];
        })
        .slice()
        .sort(function (a, b) {
          if (a.block === 'header' || b.block === 'header') return a.block === 'header' ? -1 : 1;
          return (Number(a.y) || 0) - (Number(b.y) || 0) || (Number(a.x) || 0) - (Number(b.x) || 0);
        });
      const rows: RsRow[] = [];
      for (let i = 0; i < blocks.length; i++) {
        const a = blocks[i];
        const cell = _fromV5Block(a);
        const b = blocks[i + 1];
        if (
          b &&
          Number(b.y) === Number(a.y) &&
          Number(a.w) <= 6 &&
          Number(b.w) <= 6 &&
          canHalf(a.block) &&
          canHalf(b.block)
        ) {
          cell.size = 'half';
          const other = _fromV5Block(b);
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
  function _fromV5Block(b: RsV5Block): RsCell {
    const def = BLOCKS[b.block];
    const cell: RsCell = { block: b.block, size: 'row' };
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
  function normalizeForm(raw: RsSaved | null | undefined): RsForm {
    let base: RsSaved | null = raw && typeof raw === 'object' ? raw : null;
    if (base && !Array.isArray(base.pages) && !Array.isArray(base.sides)) {
      if (Array.isArray(base.front) || Array.isArray(base.back)) base = _v3ToPages(base as RsV3);
      else base = null;
    }
    if (!base) base = FORM_REPORT_CARD;
    if (
      Array.isArray(base.pages) &&
      base.pages.some(function (pg) {
        return pg && Array.isArray(pg.rows);
      })
    ) {
      base = _v4ToV5(base as RsV4);
    }
    if (!Array.isArray(base.sides)) base = _v5ToV6(base as RsV5);
    const seen: Record<string, boolean> = {};
    let head = null as RsCell | null;
    let sides = (base.sides as RsSide[]).map(function (sd) {
      const rows: RsRow[] = [];
      ((sd && sd.rows) || []).forEach(function (row) {
        const cells = ((row && row.cells) || [])
          .map(_cleanCell)
          .filter(function (c: RsCell | null) {
            if (!c || seen[c.block]) return false;
            seen[c.block] = true;
            if (c.block === 'header') {
              head = c;
              return false;
            }
            return true;
          })
          .slice(0, 2) as RsCell[];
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
    const header: RsCell = { block: 'header', size: 'row' };
    if (head && head.options) header.options = head.options;
    seen.header = true;
    sides[0].rows.unshift({ cells: [header] });
    const pinned =
      base.pinned && BLOCKS[base.pinned] && BLOCKS[base.pinned].pinnable && seen[base.pinned] ? base.pinned : null;
    if (pinned) {
      // The pinned block is the last row of its side, alone, at Row width.
      sides.forEach(function (sd) {
        let at = -1;
        sd.rows.forEach(function (row, i) {
          if (
            row.cells.some(function (c) {
              return c.block === pinned;
            })
          )
            at = i;
        });
        if (at < 0) return;
        const row = sd.rows.splice(at, 1)[0];
        const rest = row.cells.filter(function (c) {
          return c.block !== pinned;
        });
        if (rest.length) sd.rows.splice(at, 0, { cells: rest });
        const cell = row.cells.find(function (c) {
          return c.block === pinned;
        }) as RsCell;
        cell.size = 'row';
        sd.rows.push({ cells: [cell] });
      });
    }
    const per: Record<string, { hide: string[] }> = {};
    if (base.perStudent && typeof base.perStudent === 'object') {
      Object.keys(base.perStudent).forEach(function (sid) {
        const e = ((base as RsSaved).perStudent as NonNullable<RsSaved['perStudent']>)[sid];
        const hide = Array.isArray(e && e.hide)
          ? (e.hide as string[]).filter(function (id) {
              return BLOCKS[id] && id !== 'header';
            })
          : [];
        if (hide.length) per[sid] = { hide: hide };
      });
    }
    const out: RsForm = {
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
      const folded: Record<string, number> = {};
      Object.keys(base.folded).forEach(function (id) {
        const at = Number(((base as RsSaved).folded as Record<string, unknown>)[id]);
        if (seen[id] && id !== 'header' && at >= 1 && at === Math.floor(at)) folded[id] = at;
      });
      if (Object.keys(folded).length) out.folded = folded;
    }
    return out;
  }

  /* ── Reading the form ─────────────────────────────────────────── */
  function hiddenFor(f: RsForm, sid: string): string[] {
    const e = f.perStudent && f.perStudent[sid];
    return e && e.hide ? e.hide.slice() : [];
  }

  return {
    BLOCKS: BLOCKS,
    normalizeForm: normalizeForm,
    hiddenFor: hiddenFor,
  };
})();

window.ReportSheets = ReportSheets; // bridge until the classic files that read it import it

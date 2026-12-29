// @ts-check
/* grade-report.js — the grade parts One Report (report-one.js) prints:
   the Assessments list (listPart), one row per assessment in the year to
   date as of the report's end; the summary by category (summaryHtml);
   the course grade line, Overall Proficiency in a Proficiency class
   (termHtml); and the Feedback Pages after the report (feedbackPages,
   drawn on sides by sideHtml). It also reads a class's saved Quick Report
   choices (options), which ReportOne.fromGrade opens as a model.

   A row's columns follow the class's grading style (DECISIONS, "The
   Quick Report's columns", 2026-11-12): in a Proficiency class Date,
   Assignment, Category and Result, the Result what the piece was assessed
   in ("Developing +", "8 / 10", Complete, Missing, Excused); a Both class
   adds Percent; a Letter class prints Score, Out Of, % and the note, as it
   always has. Work not yet assessed leaves its Result (or Score) blank.

   Feedback Pages: a card for every assessment with a rubric or written
   feedback (ReportFeedback.forStudent and .cardHtml), down two columns,
   on as many sides as they need. Each card is measured at the column's
   width and the columns are filled by those heights (packColumns); a
   card never splits, except a rubric taller than a whole column, which
   splits between its criterion rows (splitRows). */
import {
  _assessmentDate,
  formatLevelAs,
  formatPointsPercent,
  getAssessmentGroupPercentage,
  levelFigure,
  pieceTotal,
  tagMarksByAssessment,
} from './calc.ts';

export const GradeReport = (function () {
  'use strict';

  // old-app-only: start
  /* These parts are drawn in the set of scores Progress Reports use
     (teacher/report-scores.js): each function named here runs inside
     ReportScores.withReportScores every time it is called, so its rows,
     its summary and its Feedback Pages read no grade outside it. */
  var _inReportScores = function <F>(fn: F): F {
    return (ReportScores as ReportScoped).scoped('progress', fn);
  };
  var rows = _inReportScores(rowsBare);
  var categorySummary = _inReportScores(categorySummaryBare);
  var feedbackItems = _inReportScores(feedbackItemsBare);
  var extraCards = _inReportScores(extraCardsBare);
  // The pieces One Report (report-one.js) draws its parts with.
  var listPart = _inReportScores(listPartBare);
  var printedRows = _inReportScores(printedRowsBare);
  var _summaryHtml = _inReportScores(_summaryHtmlBare);
  var _termHtml = _inReportScores(_termHtmlBare);
  var _feedbackPages = _inReportScores(_feedbackPagesBare);

  var GAP = 12;
  var ROW_W = 720;
  // old-app-only: end
  // ungraded: list the year's work with no mark yet, up to today (Colin,
  // Oct 29: leaving it off can mislead), its score blank (Colin,
  // 2026-11-12: no dash, no words).
  // numbers: a "#" column numbering the rows in the order they print, off
  // until the teacher ticks Assignment Numbers.
  // feedback: the Feedback Pages after the grade sheet, off until the
  // teacher turns them on. rubrics and comments say what the assessment
  // cards show; observations and termComment add a card each after them.
  var DEFAULTS: GradeReportChoices = {
    summary: true,
    ungraded: true,
    numbers: false,
    order: 'oldest',
    name: 'preferred',
    feedback: false,
    rubrics: true,
    comments: true,
    observations: false,
    termComment: false,
    // One Report's Assessments part: the rows' range (the year to date,
    // this term, or the last 10 printed), and only the Missing rows.
    range: 'all',
    missingOnly: false,
  };
  var FLAGS: GradeReportFlag[] = [
    'summary',
    'ungraded',
    'numbers',
    'feedback',
    'rubrics',
    'comments',
    'observations',
    'termComment',
    'missingOnly',
  ];
  // old-app-only: start
  /* The table's size: its type and its row height in px (measured again
     for each student's list). */
  var TIER: GradeReportTier = { key: 'regular', rowPx: 19 };
  // old-app-only: end

  /* The class's choices, with the defaults filled in. */
  function options(saved: GradeReportListOpts | null | undefined): GradeReportChoices {
    var o = Object.assign({}, DEFAULTS);
    if (saved && typeof saved === 'object') {
      FLAGS.forEach(function (k) {
        if (typeof saved[k] === 'boolean') o[k] = saved[k];
      });
      if (saved.order === 'newest' || saved.order === 'oldest') o.order = saved.order;
      if (saved.name === 'first' || saved.name === 'preferred') o.name = saved.name;
      if (saved.range === 'term' || saved.range === 'last10') o.range = saved.range;
    }
    return o;
  }

  // old-app-only: start
  /* Which mark columns the class shows: the percent in a Letter or Both
     class. byName: a Proficiency or Both class prints a level as its
     proficiency ("Proficient +"), never a figure out of 4 (DECISIONS,
     "Student-facing levels are proficiencies", 2026-11-12), and one Result
     column in place of Score and Out Of (resultText). */
  function columnsFor(cid: string): GradeReportShow {
    var mode = typeof courseGradeMode === 'function' ? courseGradeMode(cid) : 'proficiency';
    return { percent: mode !== 'proficiency', byName: mode !== 'letter' };
  }

  /* One formatter, made once: toLocaleDateString with options makes one
     each call, and Everyone dates every row of every report (about 15% of
     its draw). An unreadable date still reads "Invalid Date", as before. */
  var _whenFormat: Intl.DateTimeFormat | null = null;
  function _when(d: string | null | undefined): string {
    if (!d) return '';
    var date = parseLocalDate(d);
    if (isNaN(date as unknown as number)) return 'Invalid Date'; // isNaN reads a Date as its time
    if (!_whenFormat) _whenFormat = new Intl.DateTimeFormat('en-CA', { month: 'short', day: 'numeric' });
    return _whenFormat.format(date);
  }

  /* One student's rows: the assessments in the year to date as of the
     report's end (Colin, 2026-11-03) that have a mark or are
     Missing or Excused, and with Ungraded Assignments on, the work dated up
     to today with no mark yet, its score blank. Work not yet due is left
     off. { n, date, title, category, score, outOf, percent, note }, n the
     row's number, 1, 2, 3 in the order the rows print. */
  function rowsBare(cid: string, student: FvStudent, opts: GradeReportListOpts | null | undefined): GradeReportRow[] {
    opts = options(opts);
    var cats: Record<string, string | undefined> = {};
    ((getCategories(cid) || []) as FvCategory[]).forEach(function (c) {
      cats[c.id] = c.name;
    });
    var list = (getAssignedAssessments(cid) as FvAssessment[])
      .filter(function (a) {
        return (
          a &&
          !(typeof isDibelsScored === 'function' && isDibelsScored(a)) &&
          assessmentInYearToDate(cid, a) &&
          (opts.range !== 'term' || assessmentInTermWindow(cid, a))
        );
      })
      .map(function (a) {
        return { a: a, d: _assessmentDate(a) || '' };
      })
      .sort(function (x, y) {
        return x.d.localeCompare(y.d) || String(x.a.title || '').localeCompare(String(y.a.title || ''));
      });
    if (opts.order === 'newest') list.reverse();
    var today = typeof courseToday === 'function' ? courseToday(cid) : new Date().toISOString().slice(0, 10);
    var out: GradeReportRow[] = [];
    list.forEach(function (x) {
      var a = x.a;
      var cv = assessmentCellValue(cid, student.id, a);
      var row: GradeReportRow = {
        id: a.id,
        date: _when(x.d),
        title: a.title || '',
        category: cats[(a.categoryId || a.category_id) as string] || '',
        score: '',
        outOf: '',
        percent: '',
        note: cv.late ? 'Late' : '',
        d: x.d,
      };
      if (cv.kind === 'dibels') return;
      var ungraded = cv.kind === 'none' || (cv.kind === 'level' && !(cv.value > 0));
      if (ungraded) {
        if (!opts.ungraded || (x.d && x.d > today)) return;
      } else if (cv.kind === 'status') {
        row.note = cv.status === 'EXC' ? 'Excused' : 'Missing';
      } else if (cv.kind === 'complete') {
        row.score = cv.mark === 'complete' ? 'Complete' : 'Incomplete';
      } else if (cv.kind === 'points') {
        var max = cv.outOf || pieceTotal(a) || 100;
        row.score = formatPoints(cv.value);
        row.outOf = formatPoints(max);
        row.percent = formatPointsPercent(cv.value, max);
        // A Letter class's Proficiency Word: the band the points fall in.
        if (courseGradeMode(cid) === 'letter') row.word = _profWord(cv.level);
      } else if (cv.kind === 'level' && cv.value > 0) {
        // A Letter class prints the level out of 4 as it always has; a
        // Proficiency or Both class prints its name with its + or −
        // (calc.js nearestScoreLevelName), the Both class's % in its own
        // column.
        if (courseGradeMode(cid) === 'letter') {
          row.score = levelFigure(cv.value);
          row.outOf = '4';
          row.word = _profWord(cv.value);
        } else {
          row.score = nearestScoreLevelName(cv.value);
        }
        row.percent = cv.percentText;
      } else return;
      out.push(row);
    });
    // Only Missing Work: the rows a student still owes.
    if (opts.missingOnly)
      out = out.filter(function (r) {
        return r.note === 'Missing';
      });
    // Last 10: the ten newest of the rows that print.
    if (opts.range === 'last10' && out.length > 10) out = opts.order === 'newest' ? out.slice(0, 10) : out.slice(-10);
    out.forEach(function (r, i) {
      r.n = i + 1;
    });
    return out;
  }

  /* A level's proficiency word, for a Letter class's Proficiency column. */
  function _profWord(v: number): string {
    return window.ReportBlocks && ReportBlocks.profWord ? ReportBlocks.profWord(v) : '';
  }

  /* A row's Result in a Proficiency or Both class: what the piece was
     marked in. Missing or Excused; points as "8 / 10" (the Score and Out Of
     a Letter class prints, joined); a level's proficiency, Complete or
     Incomplete as rows() wrote it; no mark yet, blank. */
  function resultText(r: GradeReportRow): string {
    if (r.note === 'Missing' || r.note === 'Excused') return r.note;
    if (r.score && r.outOf) return r.score + ' / ' + r.outOf;
    return r.score || '';
  }

  /* The categories in the year to date: weight, how many of the rows above are in
     each (rows(), with opts), and the student's grade in each, as the
     gradebook works it out. */
  function categorySummaryBare(
    cid: string,
    student: FvStudent,
    opts: GradeReportListOpts | null | undefined,
  ): GradeReportCategoryLine[] {
    var termWork = (getAssignedAssessments(cid) as FvAssessment[]).filter(function (a) {
      return a && assessmentInYearToDate(cid, a);
    });
    var shown: Record<string, boolean> = {};
    // The count is of the work listed, not only the missing pieces.
    rows(cid, student, Object.assign({}, opts, { missingOnly: false })).forEach(function (r) {
      // One Report: an assessment left off the list is not counted (opts.omit).
      if (!(opts && opts.omit && opts.omit[r.id])) shown[r.id] = true;
    });
    return ((getCategories(cid) || []) as FvCategory[])
      .map(function (c) {
        var work = termWork.filter(function (a) {
          return (a.categoryId || a.category_id || null) === c.id;
        });
        if (!work.length) return null;
        var g = assessmentGroupGrade(cid, student.id, work, categoryCalcMode(c));
        var count = work.filter(function (a) {
          return shown[a.id];
        }).length;
        // As a student reads it (calc.js studentGroupGradeText): the
        // proficiency in a Proficiency class, never its figure.
        return {
          name: c.name,
          weight: Number(c.weight || 0),
          count: count,
          grade: studentGroupGradeText(cid, g) || '—',
        };
      })
      .filter(Boolean) as GradeReportCategoryLine[];
  }

  /* ── HTML ─────────────────────────────────────────────────── */

  /* The category and assignment columns share the width the others leave,
     by what the student's rows need (show.catPx and show.titlePx, measured
     in listPart): both print in full when they fit; when they don't,
     each gets a share in proportion to its need, the title never less
     than TITLE_MIN_PX and the category never less than 100px, and a row
     whose title or category is still too long prints on two lines. */
  var TITLE_MIN_PX = 200;
  var COL_GAP = 6; // reports.css .gr-row column-gap
  function _cols(show: GradeReportShow, tier: GradeReportTier): GradeReportCol[] {
    // Each fixed column is at least the width it has always had, and wider
    // when its widest text needs more in the fonts this machine shows and
    // prints the sheet in (show.fit, measured in listPart).
    var fit: Record<string, number> = (show.fit && show.fit.regular) || {};
    var px = function (key: string, min: number) {
      return Math.max(min, fit[key] || 0) + 'px';
    };
    var cols: GradeReportCol[] = [];
    // Assignment Numbers: a narrow bold column, wide enough for the
    // highest number (show.numPx, set in listPart).
    if (show.numbers) cols.push(['n', '#', (show.numPx || 22) + 'px', 'r']);
    // One Report can leave the Date or the Category column off (show.hide).
    var hide = show.hide || {};
    if (!hide.date) cols.push(['date', 'Date', px('date', 42), '']);
    cols.push(['title', show.titleHead || 'Assignment', 'minmax(0,1fr)', '']);
    if (!hide.category) cols.push(['category', 'Category', null, '']);
    if (show.byName || show.compact) {
      // A Proficiency or Both class: one Result column, wide enough for
      // "Developing +", "Incomplete" and "Missing" in bold, read left to
      // right like the title beside it; Percent in a Both class; the note
      // holds only Late. The width Out Of had goes to the title.
      // Side by side (show.compact), a Letter class prints the same way,
      // its score and out of joined ("2.2 / 4"), so the title keeps room.
      if (!hide.score) cols.push(['result', show.byName ? 'Result' : 'Score', px('result', 80), '']);
      if (show.percent)
        cols.push(
          show.byName ? ['percent', 'Percent', px('percent', 48), 'r'] : ['percent', '%', px('percent', 36), 'r'],
        );
      cols.push(['note', '', px('note', hide.score ? 52 : 32), '']);
    } else {
      // Score holds "Incomplete"; the note "Excused" in bold.
      if (!hide.score) {
        cols.push(['score', 'Score', px('score', 64), 'r']);
        cols.push(['outOf', 'Out Of', px('outOf', 40), 'r']);
      }
      if (show.percent) cols.push(['percent', '%', px('percent', 36), 'r']);
      // Proficiency Word, a Letter class's choice: the level's word.
      if (show.word) cols.push(['word', 'Proficiency', px('word', 70), '']);
      cols.push(['note', '', px('note', 52), '']);
    }
    var fixed = cols.reduce(function (sum, c) {
      return sum + (c[2] && /px$/.test(c[2]) ? parseFloat(c[2]) : 0);
    }, 0);
    var avail = (show.rowW || ROW_W) - fixed - COL_GAP * (cols.length - 1);
    var catNeed = show.catPx || 150;
    var titleNeed = show.titlePx || avail - catNeed;
    var cat =
      catNeed + titleNeed <= avail
        ? catNeed
        : Math.max(100, Math.min(avail - TITLE_MIN_PX, (avail * catNeed) / (catNeed + titleNeed)));
    cols.forEach(function (c) {
      if (c[0] === 'category') c[2] = Math.round(cat) + 'px';
    });
    return cols;
  }

  /* What has been measured, kept for the page: every student's report
     lists the same assignment titles and categories and has the same table
     header, so a class's reports measure each once, not once per student
     (Nov 4: year-to-date reports list the whole year's work, and redrawing
     27 students' reports took twice as long). Kept only once the fonts have
     loaded, so a font that arrives late can't leave a wrong width. */
  var _widthMemo: Record<string, Record<string, number>> = {};
  var _heightMemo: Record<string, number> = {};
  var _memoSize = 0;
  function _memoOk() {
    if (_memoSize > 20000) {
      _widthMemo = {};
      _heightMemo = {};
      _memoSize = 0;
    }
    return typeof document === 'undefined' || !document.fonts || document.fonts.status === 'loaded';
  }

  /* The widest of some texts at the table's largest type, in px. */
  function _textPx(stage: HTMLElement, names: string[]): number {
    names = names.filter(function (n, i) {
      return n && names.indexOf(n) === i;
    });
    var w = 0;
    _textWidthsMemo(stage, names, 'regular').forEach(function (x) {
      w = Math.max(w, x);
    });
    return Math.ceil(w) + 4;
  }

  /* _textWidths, measuring only the texts not measured before. */
  function _textWidthsMemo(stage: HTMLElement, names: string[], key: string): number[] {
    if (!_memoOk()) return _textWidths(stage, names, key);
    var memo = _widthMemo[key] || (_widthMemo[key] = {});
    var todo = names.filter(function (n, i) {
      var k = String(n || '');
      return !Object.prototype.hasOwnProperty.call(memo, k) && names.indexOf(n) === i;
    });
    if (todo.length) {
      _textWidths(stage, todo, key).forEach(function (w, i) {
        memo[String(todo[i] || '')] = w;
        _memoSize++;
      });
    }
    return names.map(function (n) {
      return memo[String(n || '')];
    });
  }

  /* Each text's width in a table of one tier's type, in px, in order. */
  function _textWidths(stage: HTMLElement, names: string[], key: string): number[] {
    // html-safe: key is the tier key ('regular'); every name goes through esc
    stage.innerHTML =
      '<div class="gr-table gr-' +
      key +
      '">' +
      names
        .map(function (n) {
          return (
            '<div><span class="gr-measure" style="display:inline-block;white-space:nowrap">' +
            esc(n || '') +
            '</span></div>'
          );
        })
        .join('') +
      '</div>';
    return Array.prototype.map.call(stage.querySelectorAll('.gr-measure'), function (el: HTMLElement) {
      return el.offsetWidth;
    }) as number[];
  }

  /* What the fixed columns can hold. A column sized for the widest text
     in one machine's fonts cuts it off in a wider one: on CI's Linux fonts
     "May 31" and "Developing −" were wider than the Date and Result
     columns a Mac fitted them in (Nov 12). So each column's widest texts
     (every date the format can print, every Result, Late, and what this
     student's rows hold) are measured in the sheet's own type, both in the
     font the page shows it in and in the one it prints in (reports.css
     .gr-print-font), with headroom: 4% and 2px. Each column keeps at
     least its old width, so where the old width was enough it is
     unchanged; on a Mac only Date grows ("May 28" was 41.7px of 42). More
     headroom costs the title room: at 8%, a Letter class's sheet in a
     Verdana-wide font needed a back for its rows. */
  var FIT_ROOM = 1.04;
  var _fitTexts: { dates: string[]; levels: string[] } | null = null;
  function _fitCanon() {
    if (_fitTexts) return _fitTexts;
    var dates: string[] = [];
    for (var m = 1; m <= 12; m++) {
      ['28', '30'].forEach(function (d) {
        if (m === 2 && d === '30') return;
        dates.push(_when('2026-' + (m < 10 ? '0' : '') + m + '-' + d));
      });
    }
    var levels: string[] = [];
    if (typeof scoreLevelText === 'function') {
      for (var l = 1; l <= 4; l++) {
        [-1, 0, 1].forEach(function (mod) {
          levels.push(scoreLevelText(l, mod));
        });
      }
    }
    _fitTexts = { dates: dates, levels: levels };
    return _fitTexts;
  }

  /* The width a column needs for texts at one tier's type (bold: in bold,
     as a header or a flag prints), in px, headroom included. */
  function _fitPx(
    stage: HTMLElement,
    key: string,
    texts: Array<string | number | null | undefined>,
    bold: boolean,
  ): number {
    var names = texts
      .map(function (t) {
        return t == null ? '' : String(t);
      })
      .filter(function (t, i, all) {
        return t && all.indexOf(t) === i;
      });
    if (!names.length) return 0;
    var memo: Record<string, number> = _memoOk()
      ? _widthMemo['fit-' + key + (bold ? '-b' : '')] || (_widthMemo['fit-' + key + (bold ? '-b' : '')] = {})
      : {};
    var todo = names.filter(function (n) {
      return !Object.prototype.hasOwnProperty.call(memo, n);
    });
    if (todo.length) {
      var span = function (n: string) {
        return '<span class="gr-fit" style="display:inline-block;white-space:nowrap">' + esc(n) + '</span>';
      };
      // html-safe: key is the tier key ('regular'); every name goes through esc
      stage.innerHTML =
        '<div class="gr-table gr-' +
        key +
        '"' +
        (bold ? ' style="font-weight:700"' : '') +
        '>' +
        todo
          .map(function (n) {
            return '<div>' + span(n) + '</div><div class="gr-print-font">' + span(n) + '</div>';
          })
          .join('') +
        '</div>';
      var els = stage.querySelectorAll('.gr-fit') as NodeListOf<HTMLElement>;
      todo.forEach(function (n, i) {
        var a = els[2 * i];
        var b = els[2 * i + 1];
        var px = Math.max((a && a.offsetWidth) || 0, (b && b.offsetWidth) || 0);
        // Nothing measured (no layout): kept out of the memo.
        if (px > 0) {
          memo[n] = px;
          _memoSize++;
        }
      });
    }
    var w = 0;
    names.forEach(function (n) {
      w = Math.max(w, memo[n] || 0);
    });
    return w > 0 ? Math.ceil(w * FIT_ROOM) + 2 : 0;
  }

  /* show.fit: each fixed column's need at the regular type,
     for this student's rows (_cols takes the larger of it and the
     column's usual width). */
  function _fitColumns(
    stage: HTMLElement,
    show: GradeReportShow,
    list: GradeReportRow[],
  ): Record<string, Record<string, number>> {
    var canon = _fitCanon();
    var col = function (k: 'date' | 'score' | 'outOf' | 'percent'): string[] {
      return list.map(function (x) {
        return x[k];
      });
    };
    var fit: Record<string, Record<string, number>> = {};
    ['regular'].forEach(function (key) {
      var need = function (head: string, texts: Array<string | number>, boldTexts?: string[]) {
        return Math.max(_fitPx(stage, key, [head].concat(boldTexts || []), true), _fitPx(stage, key, texts, false));
      };
      var f: Record<string, number> = {
        date: need('Date', canon.dates.concat(col('date'))),
      };
      if (show.byName || show.compact) {
        f.result = need(
          show.byName ? 'Result' : 'Score',
          canon.levels.concat(['Complete', 'Incomplete', '100 / 100'], list.map(resultText)),
          ['Missing', 'Excused'],
        );
        f.note = need('', [], show.hide && show.hide.score ? ['Late', 'Missing', 'Excused'] : ['Late']);
      } else {
        f.score = need('Score', ['Complete', 'Incomplete', '4'].concat(col('score')));
        f.outOf = need('Out Of', ['100'].concat(col('outOf')));
        f.note = need('', [], ['Late', 'Missing', 'Excused']);
        if (show.word) f.word = need('Proficiency', [1, 2, 3, 4].map(_profWord));
      }
      if (show.percent) f.percent = need(show.byName ? 'Percent' : '%', ['100%'].concat(col('percent')));
      fit[key] = f;
    });
    return fit;
  }

  /* The assignment and category cells' widths at one tier, in px (the
     category 0 when it is left off). */
  function _cellWidths(show: GradeReportShow, tier: GradeReportTier): { title: number; category: number } {
    var cols = _cols(show, tier);
    var rowW = show.rowW || ROW_W;
    var fixed = 0;
    var cat = 0;
    cols.forEach(function (c) {
      if (c[2] && /px$/.test(c[2])) fixed += parseFloat(c[2]);
      if (c[0] === 'category') cat = parseFloat(c[2] as string);
    });
    return { title: rowW - fixed - COL_GAP * (cols.length - 1), category: cat };
  }

  /* wrap: for each row of list, true when its title or category is too
     long for one line, so the row prints on two (reports.css .gr-wrap).
     asParts: the table's opening tag, its header row and each row on its
     own, each row naming its assessment (data-row), for a list in groups
     or side by side (_assemble). */
  function _tableHtml(
    list: GradeReportRow[],
    show: GradeReportShow,
    tier: GradeReportTier,
    wrap?: boolean[],
    asParts?: boolean,
  ): string | GradeReportParts {
    var cols = _cols(show, tier);
    var tmpl = cols
      .map(function (c) {
        return c[2];
      })
      .join(' ');
    // A Proficiency or Both class: the Result is resultText, Missing and
    // Excused in it in bold (gr-flag) as the note printed them; the note
    // is only Late.
    var text = function (c: GradeReportCol, v: GradeReportRow) {
      if (!(show.byName || show.compact)) return String(v[c[0]] || '');
      if (c[0] === 'result') return resultText(v);
      // With no Result column the note says Missing and Excused, as a
      // Letter class's always has.
      if (c[0] === 'note') return v.note === 'Late' || (show.hide && show.hide.score) ? v.note || '' : '';
      return String(v[c[0]] || '');
    };
    var cell = function (c: GradeReportCol, v: GradeReportRow | null, head?: boolean) {
      var t = head ? c[1] : text(c, v as GradeReportRow);
      var flag = !head && c[0] === 'result' && (t === 'Missing' || t === 'Excused');
      return (
        '<span class="gr-c gr-' +
        c[0] +
        (c[3] ? ' gr-' + c[3] : '') +
        (flag ? ' gr-flag' : '') +
        '">' +
        (head ? c[1] : esc(t)) +
        '</span>'
      );
    };
    var head =
      '<div class="gr-row gr-head">' +
      cols
        .map(function (c) {
          return cell(c, null, true);
        })
        .join('') +
      '</div>';
    var body = list.map(function (r, i) {
      return (
        '<div class="gr-row' +
        (r.note === 'Missing' ? ' gr-missing' : '') +
        (wrap && wrap[i] ? ' gr-wrap' : '') +
        (asParts && !show.allRows ? '" data-row="' + esc(String(r.id)) : '') +
        '">' +
        cols
          .map(function (c) {
            return cell(c, r);
          })
          .join('') +
        '</div>'
      );
    });
    var open =
      '<div class="gr-table gr-' +
      tier.key +
      '" style="--gr-cols:' +
      tmpl +
      ';--gr-row:' +
      tier.rowPx +
      'px;--gr-row2:' +
      (tier.row2Px ? tier.row2Px + 'px' : 'auto') +
      '">';
    if (asParts) return { open: open, head: head, rows: body };
    return open + head + body.join('') + '</div>';
  }

  /* The course grade's line: Overall Proficiency in a Proficiency class. */
  function _termHtmlBare(cid: string, student: FvStudent, ctx: PrintTermCtx | null | undefined): string {
    var term = studentGradeText(cid, student.id, ctx && ctx.termId).text;
    var show = columnsFor(cid);
    var prof = show.byName && !show.percent;
    return (
      '<div class="gr-term"><span>' +
      (prof ? 'Overall Proficiency' : 'Course Grade') +
      '</span><span class="gr-term-grade">' +
      esc(term || '—') +
      '</span></div>'
    );
  }

  /* The summary by category. */
  function _summaryHtmlBare(
    cid: string,
    student: FvStudent,
    opts: GradeReportListOpts | null | undefined,
    stage: HTMLElement | null | undefined,
  ): string {
    var html = '';
    var show = columnsFor(cid);
    var prof = show.byName && !show.percent;
    var cats = categorySummary(cid, student, opts);
    // Each column at least its usual width, and wider when its header or
    // widest text needs it in this machine's fonts (_fitPx; no stage,
    // the usual widths).
    var need = function (min: number, head: string, texts: string[]) {
      if (!stage) return min + 'px';
      return Math.max(min, _fitPx(stage, 'regular', [head], true), _fitPx(stage, 'regular', texts, false)) + 'px';
    };
    var counts = cats.map(function (c) {
      return String(c.count);
    });
    var grades = cats.map(function (c) {
      return c.grade;
    });
    var grid: string;
    if (cats.length && prof) {
      grid =
        'minmax(0,1fr) ' +
        need(90, 'Assessments', counts) +
        ' ' +
        need(110, 'Proficiency', _fitCanon().levels.concat(grades));
      html +=
        '<div class="gr-summary"><div class="gr-row gr-head" style="--gr-cols:' +
        grid +
        '"><span class="gr-c">Category</span><span class="gr-c gr-r">Assessments</span><span class="gr-c gr-r">Proficiency</span></div>' +
        cats
          .map(function (c) {
            return (
              '<div class="gr-row" style="--gr-cols:' +
              grid +
              '"><span class="gr-c">' +
              esc(c.name) +
              '</span><span class="gr-c gr-r">' +
              c.count +
              '</span><span class="gr-c gr-r">' +
              esc(c.grade) +
              '</span></div>'
            );
          })
          .join('') +
        '</div>';
    } else if (cats.length) {
      // A Both class's grade reads "Developing · C- 55.4%": wider than a
      // Letter class's "C- 55.4%", which keeps its 110px.
      grid =
        'minmax(0,1fr) ' +
        need(
          70,
          'Weight',
          ['100%'].concat(
            cats.map(function (c) {
              return c.weight + '%';
            }),
          ),
        ) +
        ' ' +
        need(90, 'Assessments', counts) +
        ' ' +
        need(show.byName ? 170 : 110, 'Grade', grades);
      html +=
        '<div class="gr-summary"><div class="gr-row gr-head" style="--gr-cols:' +
        grid +
        '"><span class="gr-c">Category</span><span class="gr-c gr-r">Weight</span><span class="gr-c gr-r">Assessments</span><span class="gr-c gr-r">Grade</span></div>' +
        cats
          .map(function (c) {
            return (
              '<div class="gr-row" style="--gr-cols:' +
              grid +
              '"><span class="gr-c">' +
              esc(c.name) +
              '</span><span class="gr-c gr-r">' +
              c.weight +
              '%</span><span class="gr-c gr-r">' +
              c.count +
              '</span><span class="gr-c gr-r">' +
              esc(c.grade) +
              '</span></div>'
            );
          })
          .join('') +
        '</div>';
    }
    return html;
  }

  /* ── The Assessments part's rows, in groups ──────────────────── */

  var HALF_W = (ROW_W - 16) / 2; // a column side by side (reports.css .gr-cols)
  // A group's heading, in rows (reports.css .gr-ghead: about 1.3 rows).
  var HEAD_U = 1.3;
  var ORGANIZE: Record<string, number> = { list: 1, category: 1, month: 1, competency: 1 };
  function _organize(o: GradeReportListOpts): string {
    var org = o && ORGANIZE[o.organize as string] ? (o.organize as string) : 'list';
    // A Missing row has no mark on any competency.
    if (org === 'competency' && o.missingOnly) org = 'list';
    return org;
  }
  function _monthName(d: string): string {
    return parseLocalDate(d).toLocaleDateString('en-CA', { month: 'long' });
  }
  /* A row with the student's mark on one competency (the level from
     tagMarksByAssessment) in place of the piece's own. */
  function _levelRow(
    cid: string,
    sid: string,
    r: GradeReportRow,
    level: number,
    a: FvAssessment | undefined,
  ): GradeReportRow {
    var x = Object.assign({}, r, {
      score: '',
      outOf: '',
      percent: '',
      word: '',
      note: r.note === 'Late' ? 'Late' : '',
    });
    var own: string | null = null;
    if (a && typeof isPointsScored === 'function' && isPointsScored(a)) {
      var pc = getAssessmentGroupPercentage(cid, sid, [a]);
      if (pc && pc.pct != null) own = formatPointsPercent(pc.pct, 100);
    }
    var mode = courseGradeMode(cid);
    if (mode === 'letter') {
      x.score = levelFigure(level);
      x.outOf = '4';
      x.percent = own || formatLevelAs(cid, level, 'percent');
      x.word = _profWord(level);
    } else {
      x.score = nearestScoreLevelName(level);
      x.percent = mode === 'both' ? own || formatLevelAs(cid, level, 'percent') : '';
    }
    return x;
  }

  /* The Assessments part's rows in the order they print, each with its
     group: [{ r, g, gi, name, grade }], g the group's index, gi the row's
     index in its group. One List is one group with no name. o: the
     part's choices (ReportOne _listOpts): organize, catGrade, per, omit,
     and what rows() reads. Rows are numbered in print order. */
  function _entries(cid: string, student: FvStudent, o: GradeReportListOpts): GradeReportEntry[] {
    // Missing Work reads the gradebook, not the list: no missing piece is
    // left off it (DECISIONS, "One Report").
    var omit: Record<string, boolean> = o.missingOnly ? {} : o.omit || {};
    var org = _organize(o);
    var list = rows(cid, student, o).filter(function (r) {
      return !omit[r.id];
    });
    var groups: GradeReportGroup[] = [];
    if (org === 'category') {
      var termWork = (getAssignedAssessments(cid) as FvAssessment[]).filter(function (a) {
        return assessmentInYearToDate(cid, a);
      });
      var byCat: Record<string, GradeReportGroup> = {};
      var cats = ((getCategories(cid) || []) as FvCategory[]).map(function (c) {
        var g: GradeReportGroup = { name: c.name || '', grade: '', rows: [] };
        if (o.catGrade !== false) {
          var gg = assessmentGroupGrade(
            cid,
            student.id,
            termWork.filter(function (a) {
              return (a.categoryId || a.category_id || null) === c.id;
            }),
            categoryCalcMode(c),
          );
          g.grade = [Number(c.weight || 0) + '% of grade', studentGroupGradeText(cid, gg)].filter(Boolean).join(' · ');
        }
        byCat[c.name || ''] = g;
        return g;
      });
      var none: GradeReportGroup = { name: 'No Category', grade: '', rows: [] };
      list.forEach(function (r) {
        (r.category && byCat[r.category] ? byCat[r.category] : none).rows.push(r);
      });
      groups = cats.concat([none]);
    } else if (org === 'month') {
      list.forEach(function (r) {
        var key = r.d ? r.d.slice(0, 7) : '';
        var g = groups[groups.length - 1];
        if (!g || g.key !== key) groups.push((g = { key: key, name: r.d ? _monthName(r.d) : 'Undated', rows: [] }));
        g.rows.push(r);
      });
    } else if (org === 'competency') {
      var per = Math.max(1, Number(o.per) || 5);
      var byId: Record<string, FvAssessment> = {};
      (getAssignedAssessments(cid) as FvAssessment[]).forEach(function (a) {
        byId[a.id] = a;
      });
      var secs = (
        window.ReportBlocks && ReportBlocks.reportSections ? ReportBlocks.reportSections(cid) : []
      ) as FvSection[];
      secs.forEach(function (sec) {
        var best: Record<string, number> = {};
        (sec.tags || []).forEach(function (tag) {
          (tagMarksByAssessment(cid, student.id, tag.id) as PrintTagMark[]).forEach(function (sc) {
            if (sc.score > 0 && (best[sc.assessmentId] == null || sc.score > best[sc.assessmentId]))
              best[sc.assessmentId] = sc.score;
          });
        });
        var mine = list
          .filter(function (r) {
            return best[r.id] != null;
          })
          .slice(0, per)
          .map(function (r) {
            return _levelRow(cid, student.id, r, best[r.id], byId[r.id]);
          });
        if (mine.length) groups.push({ name: ReportBlocks.competencyLabel(sec), grade: '', rows: mine });
      });
    } else groups = [{ name: '', grade: '', rows: list }];
    var out: GradeReportEntry[] = [];
    groups
      .filter(function (g) {
        return g.rows.length;
      })
      .forEach(function (g, gx) {
        g.rows.forEach(function (r, gi) {
          out.push({ r: r, g: gx, gi: gi, name: g.name, grade: g.grade });
        });
      });
    out.forEach(function (e, i) {
      e.r.n = i + 1;
    });
    return out;
  }

  /* The rows the Assessments part prints, in order, numbered as they
     print: for the Feedback Pages' card numbers. */
  function printedRowsBare(cid: string, student: FvStudent, o: GradeReportListOpts): GradeReportRow[] {
    return _entries(cid, student, o).map(function (e) {
      return e.r;
    });
  }

  /* A group's heading over its first row in a column: its name, and the
     category's weight and grade on its first row only. */
  function _gheadHtml(name: string, grade: string | undefined, cont: boolean): string {
    if (!name) return '';
    return (
      '<div class="gr-ghead"><span>' +
      esc(name + (cont ? ' (continued)' : '')) +
      '</span>' +
      (grade && !cont ? '<span class="gr-ggrade">' + esc(grade) + '</span>' : '') +
      '</div>'
    );
  }

  /* The list in groups, or side by side, from its rows' parts (_tableHtml
     asParts). items: [{ row (its .gr-row), g, gi, name, grade, u }], u the
     row's height in rows. Each row and the heading over it are one item
     (.gr-item), so a page break never leaves a heading at the foot of a
     page. A group cut by a page or by the columns carries on under its
     name and "(continued)". Side by side, the rows split where the two
     columns come out most nearly even, read down the left, then the right. */
  function _assemble(t: { open: string; head: string }, items: GradeReportItem[], two: boolean, headU: number): string {
    var item = function (x: GradeReportItem, first: boolean) {
      var head = x.gi === 0 ? _gheadHtml(x.name, x.grade, false) : first ? _gheadHtml(x.name, '', true) : '';
      return (
        '<div class="gr-item" data-g="' +
        x.g +
        '" data-gi="' +
        x.gi +
        '" data-gn="' +
        esc(x.name) +
        '" data-gg="' +
        esc(x.grade || '') +
        '" data-u="' +
        x.u +
        '">' +
        head +
        x.row +
        '</div>'
      );
    };
    var col = function (list: GradeReportItem[]) {
      return (
        t.open +
        t.head +
        list
          .map(function (x, i) {
            return item(x, i === 0);
          })
          .join('') +
        '</div>'
      );
    };
    if (!two || items.length < 2) return two ? '<div class="gr-cols">' + col(items) + '</div>' : col(items);
    var unit = function (x: GradeReportItem, first: boolean) {
      return x.u + (x.name && (x.gi === 0 || first) ? headU : 0);
    };
    var best = 1;
    var bestH = Infinity;
    for (var k = 1; k < items.length; k++) {
      var left = 0;
      var right = 0;
      for (var i = 0; i < items.length; i++) {
        if (i < k) left += unit(items[i], i === 0);
        else right += unit(items[i], i === k);
      }
      var h = Math.max(left, right);
      if (h < bestH) {
        bestH = h;
        best = k;
      }
    }
    return '<div class="gr-cols">' + col(items.slice(0, best)) + col(items.slice(best)) + '</div>';
  }

  /* One Report's Assessments part: the student's rows as one table at the
     regular size, with the rows too long for one line marked, and the rows
     themselves. o: the part's choices (ReportOne _listOpts): omit ({ id:
     true }, the assessments left off), hide (columns left off), numbers,
     organize (list, category, month, competency), columns ('two': side
     by side), word, catGrade, per, range, missingOnly. The rows are
     numbered as they print. One List in one column is the table the
     Assessments list has always been. */
  function listPartBare(
    cid: string,
    student: FvStudent,
    o: GradeReportListOpts,
    stage: HTMLElement,
  ): { list: GradeReportRow[]; html: string } {
    var show = columnsFor(cid);
    var org = _organize(o);
    var two = o.columns === 'two';
    var entries = _entries(cid, student, o);
    var list = entries.map(function (e) {
      return e.r;
    });
    var hide = Object.assign({}, o.hide || {});
    if (org === 'category') hide.category = true;
    // A Proficiency or Both class always prints the Result.
    if (show.byName) delete hide.score;
    if (two) {
      // Side by side there is no room for the category: grouped by it, it
      // heads the rows instead.
      hide.category = true;
      show.rowW = HALF_W;
      show.compact = true;
    }
    show.hide = Object.keys(hide).length ? hide : o.hide || null;
    if (o.percent === false) show.percent = false;
    show.word = !!o.word && !show.byName && !two;
    show.titleHead = 'Assessment';
    // Only Missing Work: every row prints, none can be left off.
    show.allRows = !!o.missingOnly;
    if (o.numbers && org !== 'competency') {
      show.numbers = true;
      show.numPx = 8 + 7 * String(Math.max(1, list.length)).length;
    }
    show.fit = _fitColumns(stage, show, list);
    if (show.numbers)
      show.numPx = Math.max(show.numPx as number, _fitPx(stage, 'regular', ['#', String(list.length)], true));
    var titles = list.map(function (r) {
      return r.title;
    });
    var cats = list.map(function (r) {
      return r.category;
    });
    show.catPx = _textPx(stage, ['Category'].concat(cats));
    show.titlePx = _textPx(stage, ['Assessment'].concat(titles));
    var tier = Object.assign({}, TIER);
    var one = _measure(stage, _tableHtml(list.slice(0, 1).concat(list.slice(0, 1)), show, tier) as string);
    var head = _measure(stage, _tableHtml([], show, tier) as string);
    if (list.length) tier.rowPx = Math.max(tier.rowPx, (one - head) / 2);
    var cw = _cellWidths(show, tier);
    var tw = _textWidthsMemo(stage, titles, 'regular');
    var cwid = _textWidthsMemo(stage, cats, 'regular');
    var tall = list.map(function (r, i) {
      return (tw[i] || 0) > cw.title || (cw.category > 0 && (cwid[i] || 0) > cw.category);
    });
    if (tall.indexOf(true) >= 0) {
      var sample = Object.assign({}, list[0], { title: new Array(80).join('Assignment ') });
      var two2 = _measure(stage, _tableHtml([sample, sample], show, tier, [true, true]) as string);
      tier.row2Px = Math.max(tier.rowPx + 10, Math.ceil((two2 - head) / 2));
    }
    if (!list.length) {
      // Only Missing Work with none to list says so, with the day it is true.
      if (!o.missingOnly) return { list: list, html: '' };
      var day = typeof courseToday === 'function' ? courseToday(cid) : new Date().toISOString().slice(0, 10);
      return {
        list: list,
        html:
          '<div class="gr-none">None <span class="gr-asof" data-print-date>As of ' +
          esc(parseLocalDate(day).toLocaleDateString('en-CA', { month: 'short', day: 'numeric', year: 'numeric' })) +
          '</span></div>',
      };
    }
    if (org === 'list' && !two) return { list: list, html: _tableHtml(list, show, tier, tall) as string };
    var t = _tableHtml(list, show, tier, tall, true) as GradeReportParts;
    var row2 = tier.row2Px || tier.rowPx;
    var items = entries.map(function (e, i) {
      return {
        row: t.rows[i],
        g: e.g,
        gi: e.gi,
        name: e.name,
        grade: e.grade,
        u: tall[i] ? row2 / tier.rowPx : 1,
      };
    });
    return { list: list, html: _assemble(t, items, two, HEAD_U) };
  }

  /* An Assessments part in groups or side by side (listPart) with only
     its rows [start, end), laid out again as the whole list is. */
  function listPiece(html: string, start: number, end: number): string {
    var tpl = document.createElement('div');
    // html-safe: html is listPart's own render (escaped), parsed in a detached div
    tpl.innerHTML = html;
    var body = tpl.querySelector('.gr-cols') || tpl.querySelector('.gr-table');
    var table = tpl.querySelector('.gr-table');
    if (!body || !table) return html;
    var headEl = table.querySelector('.gr-head');
    var shell = table.cloneNode(false) as HTMLElement;
    var t = { open: shell.outerHTML.replace(/<\/div>$/, ''), head: headEl ? headEl.outerHTML : '' };
    var items = Array.prototype.map.call(tpl.querySelectorAll('.gr-item'), function (el: Element) {
      var row = el.querySelector('.gr-row');
      return {
        row: row ? row.outerHTML : '',
        g: Number(el.getAttribute('data-g')) || 0,
        gi: Number(el.getAttribute('data-gi')) || 0,
        name: el.getAttribute('data-gn') || '',
        grade: el.getAttribute('data-gg') || '',
        u: Number(el.getAttribute('data-u')) || 1,
      };
    }) as GradeReportItem[];
    var fresh = document.createElement('div');
    // html-safe: _assemble esc()s each name and grade; the rows are this part's own rows, already escaped
    fresh.innerHTML = _assemble(t, items.slice(start, end), !!tpl.querySelector('.gr-cols'), HEAD_U);
    body.replaceWith(fresh.firstElementChild as Element);
    if (start > 0) {
      var title = tpl.querySelector('.report-block-title');
      if (title) title.textContent = title.textContent.replace(/\s*\(continued\)$/, '') + ' (continued)';
    }
    return tpl.innerHTML;
  }

  function _measure(stage: HTMLElement, html: string): number {
    // The same markup is the same height (the table header, a sample row).
    var ok = _memoOk();
    if (ok && Object.prototype.hasOwnProperty.call(_heightMemo, html)) return _heightMemo[html];
    // html-safe: html is _tableHtml, escaped
    stage.innerHTML = '<div class="sheet-item">' + html + '</div>';
    var h = (stage.firstChild as HTMLElement).offsetHeight;
    if (ok) {
      _heightMemo[html] = h;
      _memoSize++;
    }
    return h;
  }

  function _sideHtml(body: string, paper: string, kind: string, from: number, cls: string): string {
    return (
      '<div class="report-sheet ' +
      (cls || 'gr-sheet') +
      '" data-paper="' +
      paper +
      '"' +
      (kind ? ' data-kind="' + kind + '" data-side="' + from + '"' : '') +
      '><div class="sheet-body">' +
      body +
      '</div></div>'
    );
  }

  /* ── Feedback Pages ────────────────────────────────────────── */

  var FB_COL_GAP = 16; // between the two columns (reports.css .fb-cols)
  var FB_COL_W = (ROW_W - FB_COL_GAP) / 2;
  var FB_CARD_GAP = 12; // between cards in a column (.fb-col)

  /* A rubric taller than a whole column, cut between its criterion rows
     (a criterion and its comment row are one entry in `rows`). parts, in
     px: head (the title bar and the level header row, with the card's top
     edge), contHead (the same on a later piece, its title ending
     "(continued)"), foot (the card's bottom edge under the table) and tail
     (the last piece's bottom: the overall Feedback and the edge).
     firstRoom is the room left in the column the card starts in.
     Returns { pieces: [{ from, to, h }], startNext, over }: startNext when
     not one row fits firstRoom, so the first piece starts a fresh column;
     over when a single row is taller than a column (it goes alone). */
  function splitRows(
    rows: number[],
    parts: { head: number; contHead: number; foot: number; tail: number },
    colH: number,
    firstRoom: number | null | undefined,
  ): { pieces: Array<{ from: number; to: number; h: number }>; startNext: boolean; over: boolean } {
    var n = rows.length;
    var pieces: Array<{ from: number; to: number; h: number }> = [];
    var room = firstRoom == null ? colH : Math.min(firstRoom, colH);
    var startNext = false;
    var over = false;
    var i = 0;
    while (i < n) {
      var head = pieces.length ? parts.contHead : parts.head;
      var sum = 0;
      var j = i;
      while (j < n && head + sum + rows[j] + (j === n - 1 ? parts.tail : parts.foot) <= room) {
        sum += rows[j];
        j++;
      }
      if (j === i) {
        if (room < colH) {
          if (!pieces.length) startNext = true;
          room = colH;
          continue;
        }
        sum = rows[j];
        j++;
        over = true;
      }
      pieces.push({ from: i, to: j, h: head + sum + (j === n ? parts.tail : parts.foot) });
      i = j;
      room = colH;
    }
    return { pieces: pieces, startNext: startNext, over: over };
  }

  /* The cards down two columns a side, in order: each goes under the one
     before it while it fits the room left, else to the top of the next
     column (left, then right, then the next side). Nothing moves back to
     fill a gap, so the order holds. entries: a height in px, or { h, rows,
     head, contHead, foot, tail } for a rubric that may split (splitRows),
     which it does only when taller than a column. opts.gap: px between
     cards (12). Returns { sides: [[left, right]], over }, each column a
     list of { i (the entry), h } and, on a piece of a split rubric,
     { from, to, part, last }. over: something taller than a column that
     could not be split; it sits alone at the top of a column. */
  function packColumns(
    entries: GradeReportCard[],
    colH: number,
    opts: { gap?: number } | null | undefined,
  ): { sides: GradeReportPlaced[][][]; over: boolean } {
    var gap = opts && opts.gap != null ? opts.gap : FB_CARD_GAP;
    var sides: GradeReportPlaced[][][] = [];
    var c = 1;
    var used = 0;
    var over = false;
    function next() {
      c++;
      used = 0;
      if (c > 1) {
        sides.push([[], []]);
        c = 0;
      }
    }
    function room() {
      return used ? colH - used - gap : colH;
    }
    function put(p: GradeReportPlaced) {
      if (used) used += gap;
      used += p.h;
      sides[sides.length - 1][c].push(p);
    }
    if (!entries.length) return { sides: [], over: false };
    next();
    entries.forEach(function (e, i) {
      var h = typeof e === 'number' ? e : e.h;
      if (h <= room()) return put({ i: i, h: h });
      if (h <= colH) {
        next();
        return put({ i: i, h: h });
      }
      if (e && (e as GradeReportCardParts).rows && (e as GradeReportCardParts).rows.length > 1) {
        var r = splitRows((e as GradeReportCardParts).rows, e as GradeReportCardParts, colH, room());
        if (r.startNext && used) next();
        r.pieces.forEach(function (p, k) {
          if (k) next();
          put({ i: i, h: p.h, from: p.from, to: p.to, part: k, last: k === r.pieces.length - 1 });
        });
        if (r.over) over = true;
        return;
      }
      if (used) next();
      put({ i: i, h: h });
      over = true;
    });
    return { sides: sides, over: over };
  }

  /* The student's cards: ReportFeedback's items with the class's choices.
     Rubrics off drops the rubric tables (a card with nothing left goes);
     Assignment Comments off drops the written feedback. */
  function feedbackItemsBare(cid: string, student: FvStudent, o: GradeReportListOpts): PrintFeedbackItem[] {
    if (typeof ReportFeedback === 'undefined' || !ReportFeedback.forStudent) return [];
    return ((ReportFeedback as ReportFeedbackCalls).forStudent(cid, student, { order: o.order }) as PrintFeedbackItem[])
      .map(function (it) {
        var x = Object.assign({}, it);
        if (!o.comments) x.feedback = [];
        if (!o.rubrics) x.rubric = null;
        return x;
      })
      .filter(function (x) {
        return !!x.rubric || (x.feedback && x.feedback.length > 0);
      })
      .filter(function (x) {
        // One Report: a card goes with its assessment when that is left
        // off the list, or when the card itself is removed (o.omit).
        return !(o.omit && o.omit[x.id]);
      });
  }

  /* The cards after the assessments, in order: Observations, then the Term
     Comment, each only when ticked and the student has something. rows:
     the entries the card splits between (an observation, a paragraph). */
  function extraCardsBare(
    cid: string,
    student: FvStudent,
    ctx: PrintTermCtx | null | undefined,
    o: GradeReportListOpts,
  ): PrintExtraCard[] {
    var out: PrintExtraCard[] = [];
    if (typeof ReportFeedback === 'undefined') return out;
    var termId = ctx && ctx.termId;
    if (o.observations && ReportFeedback.observations) {
      var obs = ReportFeedback.observations(cid, student, termId);
      if (obs && obs.length) out.push({ kind: 'observations', rows: obs });
    }
    if (o.termComment && ReportFeedback.termComment) {
      var text = ReportFeedback.termComment(cid, student, termId);
      var paras = String(text || '')
        .split(/\n+/)
        .map(function (t) {
          return t.trim();
        })
        .filter(Boolean);
      if (paras.length) out.push({ kind: 'term', rows: paras });
    }
    return out;
  }

  /* One piece of an extra card; part > 0 is a later piece. */
  // html-safe: ReportFeedback.observationsCardHtml / termCommentCardHtml escape every field
  function _extraHtml(x: PrintExtraCard, p?: GradeReportPiece): string {
    var rows = p ? x.rows.slice(p.from, p.to) : x.rows;
    var opts = { continued: !!(p && (p.part as number) > 0) };
    return x.kind === 'observations'
      ? (ReportFeedback as ReportFeedbackCalls).observationsCardHtml(
          rows as { date?: string; text?: string; tags?: string[] }[],
          opts,
        )
      : (ReportFeedback as ReportFeedbackCalls).termCommentCardHtml(rows.join('\n'), opts);
  }

  /* One piece of a split rubric as its own card. */
  function _pieceItem(item: PrintFeedbackItem, p: GradeReportPiece): PrintFeedbackItem {
    var x = Object.assign({}, item, {
      rubric: Object.assign({}, item.rubric, {
        rows: (item.rubric as PrintFeedbackRubric).rows.slice(p.from, p.to),
      }),
    });
    if ((p.part as number) > 0) x.title = (item.title || '') + ' (continued)';
    if (!p.last) x.feedback = [];
    return x;
  }

  /* The head of a Feedback Page: the student's name, the class, block and
     term, and the page number. */
  function _pageHeadHtml(name: string, meta: string, pageText: string): string {
    return (
      '<div class="fb-page-head"><span class="fb-page-who"><b class="fb-page-name">' +
      esc(name) +
      '</b>' +
      (meta ? '<span class="fb-page-meta"> · ' + esc(meta) + '</span>' : '') +
      '</span><span class="fb-page-n">' +
      esc(pageText) +
      '</span></div>'
    );
  }

  /* Heights in the stage, in layout px (the stage may sit under a zoom). */
  function _scale(stage: HTMLElement): number {
    return stage.getBoundingClientRect().width / stage.offsetWidth || 1;
  }
  function _measureCards(stage: HTMLElement, htmls: string[]): number[] {
    // html-safe: htmls are ReportFeedback card HTML (report-feedback-cards.js escapes every field)
    stage.innerHTML = '<div class="fb-col" style="width:' + FB_COL_W + 'px">' + htmls.join('') + '</div>';
    var k = _scale(stage);
    return Array.prototype.map.call((stage.firstChild as HTMLElement).children, function (el: Element) {
      return el.getBoundingClientRect().height / k;
    }) as number[];
  }

  /* The rubric's type steps down, 9px to 7.5px, until every word in its
     cells fits its cell (overflow-wrap would split it: "understandab|le").
     Each word is measured in its own font on a canvas against its box's
     content width; a hyphen is a place to break. The checks are 0.5px
     smaller than the descriptors (reports.css .fb-cks). */
  var FB_RB_SIZES = [9, 8.5, 8, 7.5];
  var _wordPx: Record<string, number> = {};
  var _ctx2d: CanvasRenderingContext2D | null = null;
  function _textWidth(font: string, word: string): number {
    var key = font + '|' + word;
    if (_wordPx[key] == null) {
      if (!_ctx2d) _ctx2d = document.createElement('canvas').getContext('2d');
      if (!_ctx2d) return 0;
      _ctx2d.font = font;
      _wordPx[key] = _ctx2d.measureText(word).width;
    }
    return _wordPx[key];
  }
  function _rubricTextSize(card: Element): number {
    var table = card.querySelector('table.fb-rb');
    if (!table) return FB_RB_SIZES[0];
    var max = Infinity;
    // skip: text the box does not hold (the mark, and the checks, which
    // are measured in their own boxes).
    var fit = function (box: HTMLElement, skip: string | null, extra: number) {
      var bs = getComputedStyle(box);
      var room = box.clientWidth - parseFloat(bs.paddingLeft) - parseFloat(bs.paddingRight);
      if (!(room > 0)) return;
      var walk = document.createTreeWalker(box, NodeFilter.SHOW_TEXT, {
        acceptNode: function (n) {
          var el = n.parentElement;
          return skip && el && el.closest(skip) && box.contains(el.closest(skip))
            ? NodeFilter.FILTER_REJECT
            : NodeFilter.FILTER_ACCEPT;
        },
      });
      var n: Node | null;
      while ((n = walk.nextNode())) {
        var fs = getComputedStyle(n.parentElement as HTMLElement);
        var font = fs.fontStyle + ' ' + fs.fontWeight + ' ' + fs.fontSize + ' ' + fs.fontFamily;
        var size = parseFloat(fs.fontSize);
        String(n.textContent)
          .split(/\s+/)
          .forEach(function (w) {
            w.replace(/-/g, '-\u0000')
              .split('\u0000')
              .forEach(function (part) {
                var px = part ? _textWidth(font, part) : 0;
                if (px > room) max = Math.min(max, (size * room) / px + extra);
              });
          });
      }
    };
    // The heading row is half a point larger than the cells (reports.css),
    // so its words need half a point less than the cells' size allows.
    Array.prototype.forEach.call(table.querySelectorAll('thead th'), function (cell: HTMLElement) {
      fit(cell, null, -0.5);
    });
    Array.prototype.forEach.call(table.querySelectorAll('tbody tr:not(.fb-cm) > *'), function (cell: HTMLElement) {
      fit(cell, '.fb-mk, .fb-cks', 0);
      Array.prototype.forEach.call(cell.querySelectorAll('.fb-ck > span:last-child'), function (label: HTMLElement) {
        fit(label, null, 0.5);
      });
    });
    for (var i = 0; i < FB_RB_SIZES.length; i++) if (FB_RB_SIZES[i] <= max) return FB_RB_SIZES[i];
    return FB_RB_SIZES[FB_RB_SIZES.length - 1];
  }
  function _withTextSize(html: string, size: number | null | undefined): string {
    return size && size < FB_RB_SIZES[0]
      ? html.replace(/^<div class="fb-card /, '<div style="--fb-rb-size:' + size + 'px" class="fb-card ')
      : html;
  }

  /* A rubric card's parts for splitRows, measured: the full card gives each
     criterion's height (to the next criterion's top, so the borders between
     rows count), the head above the first and the tail under the table; a
     "(continued)" piece of the first row with no Feedback gives contHead
     and foot. */
  function _rubricParts(
    stage: HTMLElement,
    item: PrintFeedbackItem,
    number: number | null | undefined,
    h: number,
    size: number,
  ): number | GradeReportCardParts {
    var cont = _pieceItem(item, { from: 0, to: 1, part: 1, last: false });
    // html-safe: two ReportFeedback.cardHtml cards (report-feedback-cards.js escapes every field); size is a number
    stage.innerHTML =
      '<div class="fb-col" style="width:' +
      FB_COL_W +
      'px">' +
      _withTextSize((ReportFeedback as ReportFeedbackCalls).cardHtml(item, { number: number }), size) +
      _withTextSize((ReportFeedback as ReportFeedbackCalls).cardHtml(cont, { number: number }), size) +
      '</div>';
    var k = _scale(stage);
    var cards = (stage.firstChild as HTMLElement).children;
    var part = function (card: Element) {
      var box = card.getBoundingClientRect();
      var table = card.querySelector('table.fb-rb');
      if (!table) return null;
      var tops = Array.prototype.map.call(table.querySelectorAll('tbody > tr:not(.fb-cm)'), function (tr: Element) {
        return tr.getBoundingClientRect().top;
      }) as number[];
      var bottom = table.getBoundingClientRect().bottom;
      return { box: box, tops: tops, bottom: bottom };
    };
    var full = part(cards[0]) as PrintMeasuredCard; // null is checked on the line below
    var one = part(cards[1]);
    if (!full || !one || full.tops.length !== (item.rubric as PrintFeedbackRubric).rows.length || !full.tops.length)
      return h;
    var rows = full.tops.map(function (t, i) {
      return ((i + 1 < full.tops.length ? full.tops[i + 1] : full.bottom) - t) / k;
    });
    return {
      h: h,
      rows: rows,
      head: (full.tops[0] - full.box.top) / k,
      tail: (full.box.bottom - full.bottom) / k,
      contHead: (one.tops[0] - one.box.top) / k,
      foot: (one.box.bottom - one.bottom) / k,
    };
  }

  /* An Observations or Term Comment card's parts for splitRows, measured
     like _rubricParts: each entry's height (to the next entry's top), the
     head above the first, the foot under the last, and the head of a
     "(continued)" piece. */
  function _extraParts(stage: HTMLElement, x: PrintExtraCard, h: number): number | GradeReportCardParts {
    var cont = _extraHtml(x, { from: 0, to: 1, part: 1 });
    // html-safe: both cards from _extraHtml, which is escaped
    stage.innerHTML = '<div class="fb-col" style="width:' + FB_COL_W + 'px">' + _extraHtml(x) + cont + '</div>';
    var k = _scale(stage);
    var sel = x.kind === 'observations' ? '.fb-obs' : '.fb-para';
    var part = function (card: Element) {
      var els = card.querySelectorAll(sel);
      var tops = Array.prototype.map.call(els, function (el: Element) {
        return el.getBoundingClientRect().top;
      }) as number[];
      var last = els[els.length - 1];
      return { box: card.getBoundingClientRect(), tops: tops, bottom: last ? last.getBoundingClientRect().bottom : 0 };
    };
    var full = part((stage.firstChild as HTMLElement).children[0]);
    var one = part((stage.firstChild as HTMLElement).children[1]);
    if (full.tops.length !== x.rows.length || !full.tops.length) return h;
    var rows = full.tops.map(function (t, i) {
      return ((i + 1 < full.tops.length ? full.tops[i + 1] : full.bottom) - t) / k;
    });
    var foot = (full.box.bottom - full.bottom) / k;
    return {
      h: h,
      rows: rows,
      head: (full.tops[0] - full.box.top) / k,
      tail: foot,
      contHead: (one.tops[0] - one.box.top) / k,
      foot: foot,
    };
  }

  /* The Feedback Pages for one student, measured in `stage`, or null with
     no cards: { count (sides), over, cards, colPx, body(page, total) },
     body giving each side's HTML, numbered from `page` of `total`. H is a
     side's height. */
  function _feedbackPagesBare(
    cid: string,
    student: FvStudent,
    ctx: PrintTermCtx | null | undefined,
    o: GradeReportListOpts,
    list: GradeReportRow[],
    stage: HTMLElement,
    H: number,
  ) {
    var items = feedbackItems(cid, student, o);
    var extras = extraCards(cid, student, ctx, o);
    if (!items.length && !extras.length) return null;
    var nums: Record<string, number | undefined> = {};
    if (o.numbers) {
      list.forEach(function (r) {
        nums[r.id] = r.n;
      });
    }
    var numberOf = function (it: PrintFeedbackItem) {
      return o.numbers && nums[it.id] != null ? nums[it.id] : null;
    };
    var sizes = items.map(function () {
      return FB_RB_SIZES[0];
    });
    var cardOf = function (i: number, piece?: GradeReportPiece): string {
      if (i >= items.length) return _extraHtml(extras[i - items.length], piece);
      var it = items[i];
      var html = (ReportFeedback as ReportFeedbackCalls).cardHtml(piece ? _pieceItem(it, piece) : it, {
        number: numberOf(it),
      });
      return _withTextSize(html, sizes[i]);
    };
    var htmls = (items as Array<PrintFeedbackItem | PrintExtraCard>).concat(extras).map(function (it, i) {
      return cardOf(i);
    });
    var course: FvCourse = (typeof COURSES !== 'undefined' && COURSES[cid]) || {};
    var block = typeof courseBlockLabel === 'function' ? courseBlockLabel(course) : '';
    var meta = [course.name, block, (ctx && ctx.termLabel) || ''].filter(Boolean).join(' · ');
    var name = typeof printedStudentName === 'function' ? printedStudentName(student, o.name) : fullName(student);
    // The widest page number it can print, so the head never grows later.
    stage.innerHTML = _pageHeadHtml(name, meta, 'Page 88 of 88');
    var headPx = (stage.firstChild as HTMLElement).getBoundingClientRect().height / _scale(stage);
    var colH = H - headPx - GAP;
    var heights = _measureCards(stage, htmls);
    var smaller = false;
    Array.prototype.forEach.call((stage.firstChild as HTMLElement).children, function (el: Element, i: number) {
      if (!items[i] || !items[i].rubric) return;
      sizes[i] = _rubricTextSize(el);
      if (sizes[i] < FB_RB_SIZES[0]) {
        htmls[i] = cardOf(i);
        smaller = true;
      }
    });
    if (smaller) heights = _measureCards(stage, htmls);
    var entries = heights.map(function (h, i) {
      if (i >= items.length)
        return h > colH && extras[i - items.length].rows.length > 1
          ? _extraParts(stage, extras[i - items.length], h)
          : h;
      var it = items[i];
      return h > colH && it.rubric && it.rubric.rows && it.rubric.rows.length > 1
        ? _rubricParts(stage, it, numberOf(it), h, sizes[i])
        : h;
    });
    // Each piece of a split rubric is measured as it prints; a piece taller
    // than its sum (a border more or less) moves its last row on.
    var packed = null as unknown as { sides: GradeReportPlaced[][][]; over: boolean }; // set by the loop below, which always runs, before any use
    for (var tries = 0; tries < 4; tries++) {
      packed = packColumns(entries, colH, { gap: FB_CARD_GAP });
      var pieces: GradeReportPlaced[] = [];
      packed.sides.forEach(function (sd) {
        sd.forEach(function (col) {
          col.forEach(function (p) {
            if (p.from != null) pieces.push(p);
          });
        });
      });
      if (!pieces.length) break;
      var real = _measureCards(
        stage,
        pieces.map(function (p) {
          return cardOf(p.i, p);
        }),
      );
      var grew = false;
      pieces.forEach(function (p, k) {
        if (real[k] > p.h + 0.5) {
          (entries[p.i] as GradeReportCardParts).rows[(p.to as number) - 1] += real[k] - p.h;
          grew = true;
        }
      });
      if (!grew) break;
    }
    var placed = function (p: GradeReportPlaced) {
      return p.from != null ? cardOf(p.i, p) : htmls[p.i];
    };
    return {
      count: packed.sides.length,
      over: packed.over,
      cards: items.length + extras.length,
      colPx: colH,
      body: function (page: number, total: number) {
        return packed.sides.map(function (sd, s) {
          return (
            _pageHeadHtml(name, meta, 'Page ' + (page + s) + ' of ' + total) +
            '<div class="fb-cols">' +
            sd
              .map(function (col) {
                return '<div class="fb-col">' + col.map(placed).join('') + '</div>';
              })
              .join('') +
            '</div>'
          );
        });
      },
    };
  }
  // old-app-only: end

  return {
    options: options,
    // old-app-only: start
    columnsFor: columnsFor,
    rows: rows,
    resultText: resultText,
    categorySummary: categorySummary,
    packColumns: packColumns,
    splitRows: splitRows,
    feedbackItems: feedbackItems,
    extraCards: extraCards,
    extraHtml: _extraHtml,
    // One Report (report-one.js) draws its parts with these.
    listPart: listPart,
    listPiece: listPiece,
    printedRows: printedRows,
    summaryHtml: _summaryHtml,
    termHtml: _termHtml,
    feedbackPages: _feedbackPages,
    sideHtml: _sideHtml,
    // old-app-only: end
  };
})();

window.GradeReport = GradeReport; // bridge until the classic files that read it import it

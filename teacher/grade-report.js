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
} from '../shared/calc.js';

export const GradeReport = (function () {
  'use strict';

  /* These parts are drawn in the set of scores Progress Reports use
     (teacher/report-scores.js): each function named here runs inside
     ReportScores.withReportScores every time it is called, so its rows,
     its summary and its Feedback Pages read no grade outside it. */
  /**
   * @template {(...args: never[]) => unknown} F
   * @param {F} fn
   * @returns {F}
   */
  var _inReportScores = function (fn) {
    return /** @type {any} */ (ReportScores).scoped('progress', fn);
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
  // ungraded: list the year's work with no mark yet, up to today (Colin,
  // Oct 29: leaving it off can mislead), its score blank (Colin,
  // 2026-11-12: no dash, no words).
  // numbers: a "#" column numbering the rows in the order they print, off
  // until the teacher ticks Assignment Numbers.
  // feedback: the Feedback Pages after the grade sheet, off until the
  // teacher turns them on. rubrics and comments say what the assessment
  // cards show; observations and termComment add a card each after them.
  /** @type {GradeReportChoices} */
  var DEFAULTS = {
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
  /** @type {GradeReportFlag[]} */
  var FLAGS = [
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
  /* The table's size: its type and its row height in px (measured again
     for each student's list). */
  /** @type {GradeReportTier} */
  var TIER = { key: 'regular', rowPx: 19 };

  /* The class's choices, with the defaults filled in. */
  /**
   * @param {GradeReportListOpts | null | undefined} saved
   * @returns {GradeReportChoices}
   */
  function options(saved) {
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

  /* Which mark columns the class shows: the percent in a Letter or Both
     class. byName: a Proficiency or Both class prints a level as its
     proficiency ("Proficient +"), never a figure out of 4 (DECISIONS,
     "Student-facing levels are proficiencies", 2026-11-12), and one Result
     column in place of Score and Out Of (resultText). */
  /**
   * @param {string} cid
   * @returns {GradeReportShow}
   */
  function columnsFor(cid) {
    var mode = typeof courseGradeMode === 'function' ? courseGradeMode(cid) : 'proficiency';
    return { percent: mode !== 'proficiency', byName: mode !== 'letter' };
  }

  /* One formatter, made once: toLocaleDateString with options makes one
     each call, and Everyone dates every row of every report (about 15% of
     its draw). An unreadable date still reads "Invalid Date", as before. */
  /** @type {Intl.DateTimeFormat | null} */
  var _whenFormat = null;
  /**
   * @param {string | null | undefined} d
   * @returns {string}
   */
  function _when(d) {
    if (!d) return '';
    var date = parseLocalDate(d);
    if (isNaN(/** @type {number} */ (/** @type {unknown} */ (date)))) return 'Invalid Date'; // isNaN reads a Date as its time
    if (!_whenFormat) _whenFormat = new Intl.DateTimeFormat('en-CA', { month: 'short', day: 'numeric' });
    return _whenFormat.format(date);
  }

  /* One student's rows: the assessments in the year to date as of the
     report's end (Colin, 2026-11-03) that have a mark or are
     Missing or Excused, and with Ungraded Assignments on, the work dated up
     to today with no mark yet, its score blank. Work not yet due is left
     off. { n, date, title, category, score, outOf, percent, note }, n the
     row's number, 1, 2, 3 in the order the rows print. */
  /**
   * @param {string} cid
   * @param {FvStudent} student
   * @param {GradeReportListOpts | null | undefined} opts
   * @returns {GradeReportRow[]}
   */
  function rowsBare(cid, student, opts) {
    opts = options(opts);
    /** @type {Record<string, string | undefined>} */
    var cats = {};
    /** @type {FvCategory[]} */ (getCategories(cid) || []).forEach(function (c) {
      cats[c.id] = c.name;
    });
    var list = /** @type {FvAssessment[]} */ (getAssignedAssessments(cid))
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
    /** @type {GradeReportRow[]} */
    var out = [];
    list.forEach(function (x) {
      var a = x.a;
      var cv = assessmentCellValue(cid, student.id, a);
      /** @type {GradeReportRow} */
      var row = {
        id: a.id,
        date: _when(x.d),
        title: a.title || '',
        category: cats[/** @type {string} */ (a.categoryId || a.category_id)] || '',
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
  /**
   * @param {number} v
   * @returns {string}
   */
  function _profWord(v) {
    return window.ReportBlocks && ReportBlocks.profWord ? ReportBlocks.profWord(v) : '';
  }

  /* A row's Result in a Proficiency or Both class: what the piece was
     marked in. Missing or Excused; points as "8 / 10" (the Score and Out Of
     a Letter class prints, joined); a level's proficiency, Complete or
     Incomplete as rows() wrote it; no mark yet, blank. */
  /**
   * @param {GradeReportRow} r
   * @returns {string}
   */
  function resultText(r) {
    if (r.note === 'Missing' || r.note === 'Excused') return r.note;
    if (r.score && r.outOf) return r.score + ' / ' + r.outOf;
    return r.score || '';
  }

  /* The categories in the year to date: weight, how many of the rows above are in
     each (rows(), with opts), and the student's grade in each, as the
     gradebook works it out. */
  /**
   * @param {string} cid
   * @param {FvStudent} student
   * @param {GradeReportListOpts | null | undefined} opts
   * @returns {GradeReportCategoryLine[]}
   */
  function categorySummaryBare(cid, student, opts) {
    var termWork = /** @type {FvAssessment[]} */ (getAssignedAssessments(cid)).filter(function (a) {
      return a && assessmentInYearToDate(cid, a);
    });
    /** @type {Record<string, boolean>} */
    var shown = {};
    // The count is of the work listed, not only the missing pieces.
    rows(cid, student, Object.assign({}, opts, { missingOnly: false })).forEach(function (r) {
      // One Report: an assessment left off the list is not counted (opts.omit).
      if (!(opts && opts.omit && opts.omit[r.id])) shown[r.id] = true;
    });
    return /** @type {GradeReportCategoryLine[]} */ (
      /** @type {FvCategory[]} */ (getCategories(cid) || [])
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
        .filter(Boolean)
    );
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
  /**
   * @param {GradeReportShow} show
   * @param {GradeReportTier} tier
   * @returns {GradeReportCol[]}
   */
  function _cols(show, tier) {
    // Each fixed column is at least the width it has always had, and wider
    // when its widest text needs more in the fonts this machine shows and
    // prints the sheet in (show.fit, measured in listPart).
    /** @type {Record<string, number>} */
    var fit = (show.fit && show.fit.regular) || {};
    /**
     * @param {string} key
     * @param {number} min
     */
    var px = function (key, min) {
      return Math.max(min, fit[key] || 0) + 'px';
    };
    /** @type {GradeReportCol[]} */
    var cols = [];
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
  /** @type {Record<string, Record<string, number>>} */
  var _widthMemo = {};
  /** @type {Record<string, number>} */
  var _heightMemo = {};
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
  /**
   * @param {HTMLElement} stage
   * @param {string[]} names
   * @returns {number}
   */
  function _textPx(stage, names) {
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
  /**
   * @param {HTMLElement} stage
   * @param {string[]} names
   * @param {string} key
   * @returns {number[]}
   */
  function _textWidthsMemo(stage, names, key) {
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
  /**
   * @param {HTMLElement} stage
   * @param {string[]} names
   * @param {string} key
   * @returns {number[]}
   */
  function _textWidths(stage, names, key) {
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
    return /** @type {number[]} */ (
      Array.prototype.map.call(stage.querySelectorAll('.gr-measure'), function (/** @type {HTMLElement} */ el) {
        return el.offsetWidth;
      })
    );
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
  /** @type {{ dates: string[], levels: string[] } | null} */
  var _fitTexts = null;
  function _fitCanon() {
    if (_fitTexts) return _fitTexts;
    /** @type {string[]} */
    var dates = [];
    for (var m = 1; m <= 12; m++) {
      ['28', '30'].forEach(function (d) {
        if (m === 2 && d === '30') return;
        dates.push(_when('2026-' + (m < 10 ? '0' : '') + m + '-' + d));
      });
    }
    /** @type {string[]} */
    var levels = [];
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
  /**
   * @param {HTMLElement} stage
   * @param {string} key
   * @param {Array<string | number | null | undefined>} texts
   * @param {boolean} bold
   * @returns {number}
   */
  function _fitPx(stage, key, texts, bold) {
    var names = texts
      .map(function (t) {
        return t == null ? '' : String(t);
      })
      .filter(function (t, i, all) {
        return t && all.indexOf(t) === i;
      });
    if (!names.length) return 0;
    /** @type {Record<string, number>} */
    var memo = _memoOk()
      ? _widthMemo['fit-' + key + (bold ? '-b' : '')] || (_widthMemo['fit-' + key + (bold ? '-b' : '')] = {})
      : {};
    var todo = names.filter(function (n) {
      return !Object.prototype.hasOwnProperty.call(memo, n);
    });
    if (todo.length) {
      /** @param {string} n */
      var span = function (n) {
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
      var els = /** @type {NodeListOf<HTMLElement>} */ (stage.querySelectorAll('.gr-fit'));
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
  /**
   * @param {HTMLElement} stage
   * @param {GradeReportShow} show
   * @param {GradeReportRow[]} list
   * @returns {Record<string, Record<string, number>>}
   */
  function _fitColumns(stage, show, list) {
    var canon = _fitCanon();
    /**
     * @param {'date' | 'score' | 'outOf' | 'percent'} k
     * @returns {string[]}
     */
    var col = function (k) {
      return list.map(function (x) {
        return x[k];
      });
    };
    /** @type {Record<string, Record<string, number>>} */
    var fit = {};
    ['regular'].forEach(function (key) {
      /**
       * @param {string} head
       * @param {Array<string | number>} texts
       * @param {string[]} [boldTexts]
       */
      var need = function (head, texts, boldTexts) {
        return Math.max(_fitPx(stage, key, [head].concat(boldTexts || []), true), _fitPx(stage, key, texts, false));
      };
      /** @type {Record<string, number>} */
      var f = {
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
  /**
   * @param {GradeReportShow} show
   * @param {GradeReportTier} tier
   * @returns {{ title: number, category: number }}
   */
  function _cellWidths(show, tier) {
    var cols = _cols(show, tier);
    var rowW = show.rowW || ROW_W;
    var fixed = 0;
    var cat = 0;
    cols.forEach(function (c) {
      if (c[2] && /px$/.test(c[2])) fixed += parseFloat(c[2]);
      if (c[0] === 'category') cat = parseFloat(/** @type {string} */ (c[2]));
    });
    return { title: rowW - fixed - COL_GAP * (cols.length - 1), category: cat };
  }

  /* wrap: for each row of list, true when its title or category is too
     long for one line, so the row prints on two (reports.css .gr-wrap).
     asParts: the table's opening tag, its header row and each row on its
     own, each row naming its assessment (data-row), for a list in groups
     or side by side (_assemble). */
  /**
   * @param {GradeReportRow[]} list
   * @param {GradeReportShow} show
   * @param {GradeReportTier} tier
   * @param {boolean[]} [wrap]
   * @param {boolean} [asParts]
   * @returns {string | GradeReportParts}
   */
  function _tableHtml(list, show, tier, wrap, asParts) {
    var cols = _cols(show, tier);
    var tmpl = cols
      .map(function (c) {
        return c[2];
      })
      .join(' ');
    // A Proficiency or Both class: the Result is resultText, Missing and
    // Excused in it in bold (gr-flag) as the note printed them; the note
    // is only Late.
    /**
     * @param {GradeReportCol} c
     * @param {GradeReportRow} v
     */
    var text = function (c, v) {
      if (!(show.byName || show.compact)) return String(v[c[0]] || '');
      if (c[0] === 'result') return resultText(v);
      // With no Result column the note says Missing and Excused, as a
      // Letter class's always has.
      if (c[0] === 'note') return v.note === 'Late' || (show.hide && show.hide.score) ? v.note || '' : '';
      return String(v[c[0]] || '');
    };
    /**
     * @param {GradeReportCol} c
     * @param {GradeReportRow | null} v
     * @param {boolean} [head]
     */
    var cell = function (c, v, head) {
      var t = head ? c[1] : text(c, /** @type {GradeReportRow} */ (v));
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
  /**
   * @param {string} cid
   * @param {FvStudent} student
   * @param {PrintTermCtx | null | undefined} ctx
   * @returns {string}
   */
  function _termHtmlBare(cid, student, ctx) {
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
  /**
   * @param {string} cid
   * @param {FvStudent} student
   * @param {GradeReportListOpts | null | undefined} opts
   * @param {HTMLElement | null | undefined} stage
   * @returns {string}
   */
  function _summaryHtmlBare(cid, student, opts, stage) {
    var html = '';
    var show = columnsFor(cid);
    var prof = show.byName && !show.percent;
    var cats = categorySummary(cid, student, opts);
    // Each column at least its usual width, and wider when its header or
    // widest text needs it in this machine's fonts (_fitPx; no stage,
    // the usual widths).
    /**
     * @param {number} min
     * @param {string} head
     * @param {string[]} texts
     */
    var need = function (min, head, texts) {
      if (!stage) return min + 'px';
      return Math.max(min, _fitPx(stage, 'regular', [head], true), _fitPx(stage, 'regular', texts, false)) + 'px';
    };
    var counts = cats.map(function (c) {
      return String(c.count);
    });
    var grades = cats.map(function (c) {
      return c.grade;
    });
    /** @type {string} */
    var grid;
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
  /** @type {Record<string, number>} */
  var ORGANIZE = { list: 1, category: 1, month: 1, competency: 1 };
  /**
   * @param {GradeReportListOpts} o
   * @returns {string}
   */
  function _organize(o) {
    var org = o && ORGANIZE[/** @type {string} */ (o.organize)] ? /** @type {string} */ (o.organize) : 'list';
    // A Missing row has no mark on any competency.
    if (org === 'competency' && o.missingOnly) org = 'list';
    return org;
  }
  /**
   * @param {string} d
   * @returns {string}
   */
  function _monthName(d) {
    return parseLocalDate(d).toLocaleDateString('en-CA', { month: 'long' });
  }
  /* A row with the student's mark on one competency (the level from
     tagMarksByAssessment) in place of the piece's own. */
  /**
   * @param {string} cid
   * @param {string} sid
   * @param {GradeReportRow} r
   * @param {number} level
   * @param {FvAssessment | undefined} a
   * @returns {GradeReportRow}
   */
  function _levelRow(cid, sid, r, level, a) {
    var x = Object.assign({}, r, {
      score: '',
      outOf: '',
      percent: '',
      word: '',
      note: r.note === 'Late' ? 'Late' : '',
    });
    /** @type {string | null} */
    var own = null;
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
  /**
   * @param {string} cid
   * @param {FvStudent} student
   * @param {GradeReportListOpts} o
   * @returns {GradeReportEntry[]}
   */
  function _entries(cid, student, o) {
    // Missing Work reads the gradebook, not the list: no missing piece is
    // left off it (DECISIONS, "One Report").
    /** @type {Record<string, boolean>} */
    var omit = o.missingOnly ? {} : o.omit || {};
    var org = _organize(o);
    var list = rows(cid, student, o).filter(function (r) {
      return !omit[r.id];
    });
    /** @type {GradeReportGroup[]} */
    var groups = [];
    if (org === 'category') {
      var termWork = /** @type {FvAssessment[]} */ (getAssignedAssessments(cid)).filter(function (a) {
        return assessmentInYearToDate(cid, a);
      });
      /** @type {Record<string, GradeReportGroup>} */
      var byCat = {};
      var cats = /** @type {FvCategory[]} */ (getCategories(cid) || []).map(function (c) {
        /** @type {GradeReportGroup} */
        var g = { name: c.name || '', grade: '', rows: [] };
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
      /** @type {GradeReportGroup} */
      var none = { name: 'No Category', grade: '', rows: [] };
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
      /** @type {Record<string, FvAssessment>} */
      var byId = {};
      /** @type {FvAssessment[]} */ (getAssignedAssessments(cid)).forEach(function (a) {
        byId[a.id] = a;
      });
      var secs = /** @type {FvSection[]} */ (
        window.ReportBlocks && ReportBlocks.reportSections ? ReportBlocks.reportSections(cid) : []
      );
      secs.forEach(function (sec) {
        /** @type {Record<string, number>} */
        var best = {};
        (sec.tags || []).forEach(function (tag) {
          /** @type {PrintTagMark[]} */ (tagMarksByAssessment(cid, student.id, tag.id)).forEach(function (sc) {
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
    /** @type {GradeReportEntry[]} */
    var out = [];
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
  /**
   * @param {string} cid
   * @param {FvStudent} student
   * @param {GradeReportListOpts} o
   * @returns {GradeReportRow[]}
   */
  function printedRowsBare(cid, student, o) {
    return _entries(cid, student, o).map(function (e) {
      return e.r;
    });
  }

  /* A group's heading over its first row in a column: its name, and the
     category's weight and grade on its first row only. */
  /**
   * @param {string} name
   * @param {string | undefined} grade
   * @param {boolean} cont
   * @returns {string}
   */
  function _gheadHtml(name, grade, cont) {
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
  /**
   * @param {{ open: string, head: string }} t
   * @param {GradeReportItem[]} items
   * @param {boolean} two
   * @param {number} headU
   * @returns {string}
   */
  function _assemble(t, items, two, headU) {
    /**
     * @param {GradeReportItem} x
     * @param {boolean} first
     */
    var item = function (x, first) {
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
    /** @param {GradeReportItem[]} list */
    var col = function (list) {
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
    /**
     * @param {GradeReportItem} x
     * @param {boolean} first
     */
    var unit = function (x, first) {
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
  /**
   * @param {string} cid
   * @param {FvStudent} student
   * @param {GradeReportListOpts} o
   * @param {HTMLElement} stage
   * @returns {{ list: GradeReportRow[], html: string }}
   */
  function listPartBare(cid, student, o, stage) {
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
      show.numPx = Math.max(
        /** @type {number} */ (show.numPx),
        _fitPx(stage, 'regular', ['#', String(list.length)], true),
      );
    var titles = list.map(function (r) {
      return r.title;
    });
    var cats = list.map(function (r) {
      return r.category;
    });
    show.catPx = _textPx(stage, ['Category'].concat(cats));
    show.titlePx = _textPx(stage, ['Assessment'].concat(titles));
    var tier = Object.assign({}, TIER);
    var one = _measure(
      stage,
      /** @type {string} */ (_tableHtml(list.slice(0, 1).concat(list.slice(0, 1)), show, tier)),
    );
    var head = _measure(stage, /** @type {string} */ (_tableHtml([], show, tier)));
    if (list.length) tier.rowPx = Math.max(tier.rowPx, (one - head) / 2);
    var cw = _cellWidths(show, tier);
    var tw = _textWidthsMemo(stage, titles, 'regular');
    var cwid = _textWidthsMemo(stage, cats, 'regular');
    var tall = list.map(function (r, i) {
      return (tw[i] || 0) > cw.title || (cw.category > 0 && (cwid[i] || 0) > cw.category);
    });
    if (tall.indexOf(true) >= 0) {
      var sample = Object.assign({}, list[0], { title: new Array(80).join('Assignment ') });
      var two2 = _measure(stage, /** @type {string} */ (_tableHtml([sample, sample], show, tier, [true, true])));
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
    if (org === 'list' && !two) return { list: list, html: /** @type {string} */ (_tableHtml(list, show, tier, tall)) };
    var t = /** @type {GradeReportParts} */ (_tableHtml(list, show, tier, tall, true));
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
  /**
   * @param {string} html
   * @param {number} start
   * @param {number} end
   * @returns {string}
   */
  function listPiece(html, start, end) {
    var tpl = document.createElement('div');
    // html-safe: html is listPart's own render (escaped), parsed in a detached div
    tpl.innerHTML = html;
    var body = tpl.querySelector('.gr-cols') || tpl.querySelector('.gr-table');
    var table = tpl.querySelector('.gr-table');
    if (!body || !table) return html;
    var headEl = table.querySelector('.gr-head');
    var shell = /** @type {HTMLElement} */ (table.cloneNode(false));
    var t = { open: shell.outerHTML.replace(/<\/div>$/, ''), head: headEl ? headEl.outerHTML : '' };
    var items = /** @type {GradeReportItem[]} */ (
      Array.prototype.map.call(tpl.querySelectorAll('.gr-item'), function (/** @type {Element} */ el) {
        var row = el.querySelector('.gr-row');
        return {
          row: row ? row.outerHTML : '',
          g: Number(el.getAttribute('data-g')) || 0,
          gi: Number(el.getAttribute('data-gi')) || 0,
          name: el.getAttribute('data-gn') || '',
          grade: el.getAttribute('data-gg') || '',
          u: Number(el.getAttribute('data-u')) || 1,
        };
      })
    );
    var fresh = document.createElement('div');
    // html-safe: _assemble esc()s each name and grade; the rows are this part's own rows, already escaped
    fresh.innerHTML = _assemble(t, items.slice(start, end), !!tpl.querySelector('.gr-cols'), HEAD_U);
    body.replaceWith(/** @type {Element} */ (fresh.firstElementChild));
    if (start > 0) {
      var title = tpl.querySelector('.report-block-title');
      if (title) title.textContent = title.textContent.replace(/\s*\(continued\)$/, '') + ' (continued)';
    }
    return tpl.innerHTML;
  }

  /**
   * @param {HTMLElement} stage
   * @param {string} html
   * @returns {number}
   */
  function _measure(stage, html) {
    // The same markup is the same height (the table header, a sample row).
    var ok = _memoOk();
    if (ok && Object.prototype.hasOwnProperty.call(_heightMemo, html)) return _heightMemo[html];
    // html-safe: html is _tableHtml, escaped
    stage.innerHTML = '<div class="sheet-item">' + html + '</div>';
    var h = /** @type {HTMLElement} */ (stage.firstChild).offsetHeight;
    if (ok) {
      _heightMemo[html] = h;
      _memoSize++;
    }
    return h;
  }

  /**
   * @param {string} body
   * @param {string} paper
   * @param {string} [kind]
   * @param {number} [from]
   * @param {string} [cls]
   * @returns {string}
   */
  function _sideHtml(body, paper, kind, from, cls) {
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
  /**
   * @param {number[]} rows
   * @param {{ head: number, contHead: number, foot: number, tail: number }} parts
   * @param {number} colH
   * @param {number | null | undefined} firstRoom
   * @returns {{ pieces: Array<{ from: number, to: number, h: number }>, startNext: boolean, over: boolean }}
   */
  function splitRows(rows, parts, colH, firstRoom) {
    var n = rows.length;
    /** @type {Array<{ from: number, to: number, h: number }>} */
    var pieces = [];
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
  /**
   * @param {GradeReportCard[]} entries
   * @param {number} colH
   * @param {{ gap?: number } | null | undefined} opts
   * @returns {{ sides: GradeReportPlaced[][][], over: boolean }}
   */
  function packColumns(entries, colH, opts) {
    var gap = opts && opts.gap != null ? opts.gap : FB_CARD_GAP;
    /** @type {GradeReportPlaced[][][]} */
    var sides = [];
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
    /** @param {GradeReportPlaced} p */
    function put(p) {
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
      if (
        e &&
        /** @type {GradeReportCardParts} */ (e).rows &&
        /** @type {GradeReportCardParts} */ (e).rows.length > 1
      ) {
        var r = splitRows(
          /** @type {GradeReportCardParts} */ (e).rows,
          /** @type {GradeReportCardParts} */ (e),
          colH,
          room(),
        );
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
  /**
   * @param {string} cid
   * @param {FvStudent} student
   * @param {GradeReportListOpts} o
   * @returns {PrintFeedbackItem[]}
   */
  function feedbackItemsBare(cid, student, o) {
    if (typeof ReportFeedback === 'undefined' || !ReportFeedback.forStudent) return [];
    return /** @type {PrintFeedbackItem[]} */ (
      /** @type {any} */ (ReportFeedback).forStudent(cid, student, { order: o.order })
    )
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
  /**
   * @param {string} cid
   * @param {FvStudent} student
   * @param {PrintTermCtx | null | undefined} ctx
   * @param {GradeReportListOpts} o
   * @returns {PrintExtraCard[]}
   */
  function extraCardsBare(cid, student, ctx, o) {
    /** @type {PrintExtraCard[]} */
    var out = [];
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
  /**
   * @param {PrintExtraCard} x
   * @param {GradeReportPiece} [p]
   * @returns {string}
   */
  function _extraHtml(x, p) {
    var rows = p ? x.rows.slice(p.from, p.to) : x.rows;
    var opts = { continued: !!(p && /** @type {number} */ (p.part) > 0) };
    return x.kind === 'observations'
      ? /** @type {any} */ (ReportFeedback).observationsCardHtml(rows, opts)
      : /** @type {any} */ (ReportFeedback).termCommentCardHtml(rows.join('\n'), opts);
  }

  /* One piece of a split rubric as its own card. */
  /**
   * @param {PrintFeedbackItem} item
   * @param {GradeReportPiece} p
   * @returns {PrintFeedbackItem}
   */
  function _pieceItem(item, p) {
    var x = Object.assign({}, item, {
      rubric: Object.assign({}, item.rubric, {
        rows: /** @type {PrintFeedbackRubric} */ (item.rubric).rows.slice(p.from, p.to),
      }),
    });
    if (/** @type {number} */ (p.part) > 0) x.title = (item.title || '') + ' (continued)';
    if (!p.last) x.feedback = [];
    return x;
  }

  /* The head of a Feedback Page: the student's name, the class, block and
     term, and the page number. */
  /**
   * @param {string} name
   * @param {string} meta
   * @param {string} pageText
   * @returns {string}
   */
  function _pageHeadHtml(name, meta, pageText) {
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
  /**
   * @param {HTMLElement} stage
   * @returns {number}
   */
  function _scale(stage) {
    return stage.getBoundingClientRect().width / stage.offsetWidth || 1;
  }
  /**
   * @param {HTMLElement} stage
   * @param {string[]} htmls
   * @returns {number[]}
   */
  function _measureCards(stage, htmls) {
    // html-safe: htmls are ReportFeedback card HTML (report-feedback-cards.js escapes every field)
    stage.innerHTML = '<div class="fb-col" style="width:' + FB_COL_W + 'px">' + htmls.join('') + '</div>';
    var k = _scale(stage);
    return /** @type {number[]} */ (
      Array.prototype.map.call(
        /** @type {HTMLElement} */ (stage.firstChild).children,
        function (/** @type {Element} */ el) {
          return el.getBoundingClientRect().height / k;
        },
      )
    );
  }

  /* The rubric's type steps down, 9px to 7.5px, until every word in its
     cells fits its cell (overflow-wrap would split it: "understandab|le").
     Each word is measured in its own font on a canvas against its box's
     content width; a hyphen is a place to break. The checks are 0.5px
     smaller than the descriptors (reports.css .fb-cks). */
  var FB_RB_SIZES = [9, 8.5, 8, 7.5];
  /** @type {Record<string, number>} */
  var _wordPx = {};
  /** @type {CanvasRenderingContext2D | null} */
  var _ctx2d = null;
  /**
   * @param {string} font
   * @param {string} word
   * @returns {number}
   */
  function _textWidth(font, word) {
    var key = font + '|' + word;
    if (_wordPx[key] == null) {
      if (!_ctx2d) _ctx2d = document.createElement('canvas').getContext('2d');
      if (!_ctx2d) return 0;
      _ctx2d.font = font;
      _wordPx[key] = _ctx2d.measureText(word).width;
    }
    return _wordPx[key];
  }
  /**
   * @param {Element} card
   * @returns {number}
   */
  function _rubricTextSize(card) {
    var table = card.querySelector('table.fb-rb');
    if (!table) return FB_RB_SIZES[0];
    var max = Infinity;
    // skip: text the box does not hold (the mark, and the checks, which
    // are measured in their own boxes).
    /**
     * @param {HTMLElement} box
     * @param {string | null} skip
     * @param {number} extra
     */
    var fit = function (box, skip, extra) {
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
      /** @type {Node | null} */
      var n;
      while ((n = walk.nextNode())) {
        var fs = getComputedStyle(/** @type {HTMLElement} */ (n.parentElement));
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
    Array.prototype.forEach.call(table.querySelectorAll('thead th'), function (/** @type {HTMLElement} */ cell) {
      fit(cell, null, -0.5);
    });
    Array.prototype.forEach.call(
      table.querySelectorAll('tbody tr:not(.fb-cm) > *'),
      function (/** @type {HTMLElement} */ cell) {
        fit(cell, '.fb-mk, .fb-cks', 0);
        Array.prototype.forEach.call(
          cell.querySelectorAll('.fb-ck > span:last-child'),
          function (/** @type {HTMLElement} */ label) {
            fit(label, null, 0.5);
          },
        );
      },
    );
    for (var i = 0; i < FB_RB_SIZES.length; i++) if (FB_RB_SIZES[i] <= max) return FB_RB_SIZES[i];
    return FB_RB_SIZES[FB_RB_SIZES.length - 1];
  }
  /**
   * @param {string} html
   * @param {number | null | undefined} size
   * @returns {string}
   */
  function _withTextSize(html, size) {
    return size && size < FB_RB_SIZES[0]
      ? html.replace(/^<div class="fb-card /, '<div style="--fb-rb-size:' + size + 'px" class="fb-card ')
      : html;
  }

  /* A rubric card's parts for splitRows, measured: the full card gives each
     criterion's height (to the next criterion's top, so the borders between
     rows count), the head above the first and the tail under the table; a
     "(continued)" piece of the first row with no Feedback gives contHead
     and foot. */
  /**
   * @param {HTMLElement} stage
   * @param {PrintFeedbackItem} item
   * @param {number | null | undefined} number
   * @param {number} h
   * @param {number} size
   * @returns {number | GradeReportCardParts}
   */
  function _rubricParts(stage, item, number, h, size) {
    var cont = _pieceItem(item, { from: 0, to: 1, part: 1, last: false });
    // html-safe: two ReportFeedback.cardHtml cards (report-feedback-cards.js escapes every field); size is a number
    stage.innerHTML =
      '<div class="fb-col" style="width:' +
      FB_COL_W +
      'px">' +
      _withTextSize(/** @type {any} */ (ReportFeedback).cardHtml(item, { number: number }), size) +
      _withTextSize(/** @type {any} */ (ReportFeedback).cardHtml(cont, { number: number }), size) +
      '</div>';
    var k = _scale(stage);
    var cards = /** @type {HTMLElement} */ (stage.firstChild).children;
    /** @param {Element} card */
    var part = function (card) {
      var box = card.getBoundingClientRect();
      var table = card.querySelector('table.fb-rb');
      if (!table) return null;
      var tops = /** @type {number[]} */ (
        Array.prototype.map.call(
          table.querySelectorAll('tbody > tr:not(.fb-cm)'),
          function (/** @type {Element} */ tr) {
            return tr.getBoundingClientRect().top;
          },
        )
      );
      var bottom = table.getBoundingClientRect().bottom;
      return { box: box, tops: tops, bottom: bottom };
    };
    var full = /** @type {PrintMeasuredCard} */ (part(cards[0])); // null is checked on the line below
    var one = part(cards[1]);
    if (
      !full ||
      !one ||
      full.tops.length !== /** @type {PrintFeedbackRubric} */ (item.rubric).rows.length ||
      !full.tops.length
    )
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
  /**
   * @param {HTMLElement} stage
   * @param {PrintExtraCard} x
   * @param {number} h
   * @returns {number | GradeReportCardParts}
   */
  function _extraParts(stage, x, h) {
    var cont = _extraHtml(x, { from: 0, to: 1, part: 1 });
    // html-safe: both cards from _extraHtml, which is escaped
    stage.innerHTML = '<div class="fb-col" style="width:' + FB_COL_W + 'px">' + _extraHtml(x) + cont + '</div>';
    var k = _scale(stage);
    var sel = x.kind === 'observations' ? '.fb-obs' : '.fb-para';
    /** @param {Element} card */
    var part = function (card) {
      var els = card.querySelectorAll(sel);
      var tops = /** @type {number[]} */ (
        Array.prototype.map.call(els, function (/** @type {Element} */ el) {
          return el.getBoundingClientRect().top;
        })
      );
      var last = els[els.length - 1];
      return { box: card.getBoundingClientRect(), tops: tops, bottom: last ? last.getBoundingClientRect().bottom : 0 };
    };
    var full = part(/** @type {HTMLElement} */ (stage.firstChild).children[0]);
    var one = part(/** @type {HTMLElement} */ (stage.firstChild).children[1]);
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
  /**
   * @param {string} cid
   * @param {FvStudent} student
   * @param {PrintTermCtx | null | undefined} ctx
   * @param {GradeReportListOpts} o
   * @param {GradeReportRow[]} list
   * @param {HTMLElement} stage
   * @param {number} H
   */
  function _feedbackPagesBare(cid, student, ctx, o, list, stage, H) {
    var items = feedbackItems(cid, student, o);
    var extras = extraCards(cid, student, ctx, o);
    if (!items.length && !extras.length) return null;
    /** @type {Record<string, number | undefined>} */
    var nums = {};
    if (o.numbers) {
      list.forEach(function (r) {
        nums[r.id] = r.n;
      });
    }
    /** @param {PrintFeedbackItem} it */
    var numberOf = function (it) {
      return o.numbers && nums[it.id] != null ? nums[it.id] : null;
    };
    var sizes = items.map(function () {
      return FB_RB_SIZES[0];
    });
    /**
     * @param {number} i
     * @param {GradeReportPiece} [piece]
     * @returns {string}
     */
    var cardOf = function (i, piece) {
      if (i >= items.length) return _extraHtml(extras[i - items.length], piece);
      var it = items[i];
      var html = /** @type {any} */ (ReportFeedback).cardHtml(piece ? _pieceItem(it, piece) : it, {
        number: numberOf(it),
      });
      return _withTextSize(html, sizes[i]);
    };
    var htmls = /** @type {Array<PrintFeedbackItem | PrintExtraCard>} */ (items).concat(extras).map(function (it, i) {
      return cardOf(i);
    });
    /** @type {FvCourse} */
    var course = (typeof COURSES !== 'undefined' && COURSES[cid]) || {};
    var block = typeof courseBlockLabel === 'function' ? courseBlockLabel(course) : '';
    var meta = [course.name, block, (ctx && ctx.termLabel) || ''].filter(Boolean).join(' · ');
    var name = typeof printedStudentName === 'function' ? printedStudentName(student, o.name) : fullName(student);
    // The widest page number it can print, so the head never grows later.
    stage.innerHTML = _pageHeadHtml(name, meta, 'Page 88 of 88');
    var headPx = /** @type {HTMLElement} */ (stage.firstChild).getBoundingClientRect().height / _scale(stage);
    var colH = H - headPx - GAP;
    var heights = _measureCards(stage, htmls);
    var smaller = false;
    Array.prototype.forEach.call(
      /** @type {HTMLElement} */ (stage.firstChild).children,
      function (/** @type {Element} */ el, /** @type {number} */ i) {
        if (!items[i] || !items[i].rubric) return;
        sizes[i] = _rubricTextSize(el);
        if (sizes[i] < FB_RB_SIZES[0]) {
          htmls[i] = cardOf(i);
          smaller = true;
        }
      },
    );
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
    var packed = /** @type {{ sides: GradeReportPlaced[][][], over: boolean }} */ (/** @type {unknown} */ (null)); // set by the loop below, which always runs, before any use
    for (var tries = 0; tries < 4; tries++) {
      packed = packColumns(entries, colH, { gap: FB_CARD_GAP });
      /** @type {GradeReportPlaced[]} */
      var pieces = [];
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
          /** @type {GradeReportCardParts} */ (entries[p.i]).rows[/** @type {number} */ (p.to) - 1] += real[k] - p.h;
          grew = true;
        }
      });
      if (!grew) break;
    }
    /** @param {GradeReportPlaced} p */
    var placed = function (p) {
      return p.from != null ? cardOf(p.i, p) : htmls[p.i];
    };
    return {
      count: packed.sides.length,
      over: packed.over,
      cards: items.length + extras.length,
      colPx: colH,
      /**
       * @param {number} page
       * @param {number} total
       */
      body: function (page, total) {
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

  return {
    options: options,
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
  };
})();

window.GradeReport = GradeReport; // bridge until the classic files that read it import it

// @ts-check
/* dash-student-cards.js — Dashboard student card rendering helpers */
import { esc } from '../shared/html.js';

export const DashStudentCards = (function () {
  'use strict';

  // The trend arrow beside the grade badge, with what it means.
  /** @type {Record<string, DscTrend>} */ var TREND = {
    up: { glyph: '&#x2191;', color: 'var(--score-3)', label: 'Rising: later work scores higher than earlier work' },
    down: { glyph: '&#x2193;', color: 'var(--score-1)', label: 'Falling: later work scores lower than earlier work' },
    flat: { glyph: '&#x2192;', color: 'var(--text-3)', label: 'Steady' },
  };
  /** @param {string} trend
   * @returns {string} */
  function trendHtml(trend) {
    var t = TREND[trend] || TREND.flat;
    return (
      '<span class="dash-card-trend" data-trend="' +
      (TREND[trend] ? trend : 'flat') +
      '" role="img" aria-label="' +
      esc(t.label) +
      '" title="' +
      esc(t.label) +
      '" style="color:' +
      t.color +
      '">' +
      t.glyph +
      '</span>'
    );
  }

  // With this many columns or fewer the strip draws labelled chips; with
  // more, thin bars.
  var CHIP_MAX = 8;

  /** @type {Record<number, string>} */ var GLYPHS = { 1: '○', 2: '◐', 3: '●', 4: '◆' };

  // A competency's full name for its segment's tooltip.
  /** @param {FvSection | null | undefined} sec
   * @returns {string} */
  function standardTitle(sec) {
    var tag = sec && sec.tags && sec.tags[0];
    var name = (sec && sec.name) || '';
    var label = tag && tag.label && tag.label !== name ? tag.label : '';
    return label ? name + ' \u2014 ' + label : name;
  }

  /** @param {FvObservation | null | undefined} o
   * @returns {string} */
  function _obDay(o) {
    return (o && (o.date || (o.created || '').slice(0, 10))) || '';
  }

  /* The card's observation line: the three newest types, days since the
     last one (amber at 3+ weeks, the dashboard's overdue rule), and how many
     this term, or in all, when no term is active.
       obs    the student's observations, newest first
       term   getActiveTerm(cid): { startsOn, endsOn } or null */
  /**
   * @param {FvObservation[] | null | undefined} obs
   * @param {string} todayStr
   * @param {DscTerm | null} term
   * @returns {DscObsSummary}
   */
  function obsSummary(obs, todayStr, term) {
    obs = obs || [];
    var dated = obs.map(function (o) {
      return Object.assign({}, o, { date: _obDay(o) });
    });
    var last = DashOverview.obsLastDate(dated);
    var inTerm =
      term && term.startsOn && term.endsOn
        ? dated.filter(function (o) {
            return o.date >= term.startsOn && o.date <= term.endsOn;
          })
        : dated;
    return {
      dots: obs.slice(0, 3).map(function (o) {
        return o.sentiment && /** @type {Record<string, { label: string }>} */ (OBS_SENTIMENTS)[o.sentiment]
          ? o.sentiment
          : 'none';
      }),
      daysSince: last ? Math.max(0, _dayNum(todayStr) - _dayNum(last)) : null,
      overdue: obs.length > 0 && DashOverview.obsIsOverdue(dated, todayStr),
      count: inTerm.length,
      inTerm: !!(term && term.startsOn && term.endsOn),
    };
  }

  /** @param {number | null} daysSince
   * @returns {string} */
  function obsWhenText(daysSince) {
    if (daysSince == null) return 'No observations yet';
    if (daysSince === 0) return 'Last observed today';
    if (daysSince === 1) return 'Last observed yesterday';
    return 'Last observed ' + daysSince + ' days ago';
  }

  /** @param {DscObsSummary} sum
   * @returns {string} */
  function obsLineHtml(sum) {
    if (sum.daysSince == null) return '<span class="dash-obs-when">No observations yet</span>';
    var label = sum.dots
      .map(function (t) {
        return t === 'none'
          ? 'no type'
          : /** @type {Record<string, { label: string }>} */ (OBS_SENTIMENTS)[t].label.toLowerCase();
      })
      .join(', ');
    return (
      '<span class="dash-obs-dots" role="img" aria-label="Newest: ' +
      esc(label) +
      '">' +
      sum.dots
        .map(function (t) {
          return '<span class="dash-obs-dot" data-type="' + t + '"></span>';
        })
        .join('') +
      '</span>' +
      '<span class="dash-obs-when' +
      (sum.overdue ? ' is-overdue' : '') +
      '">' +
      esc(obsWhenText(sum.daysSince)) +
      '</span>' +
      '<span class="dash-obs-count">\u00b7 ' +
      sum.count +
      (sum.inTerm ? ' this term' : ' in all') +
      '</span>'
    );
  }

  /* One column's value for one student, as the Curricular Competencies card
     reads it (competencyDistribution). */
  /**
   * @param {string} cid
   * @param {string} sid
   * @param {DashCol} col
   * @returns {number}
   */
  function _colValue(cid, sid, col) {
    return col.which.groupId
      ? getGroupProficiency(cid, sid, col.which.groupId)
      : getSectionProficiency(cid, sid, /** @type {string} */ (col.which.sectionId));
  }

  /* What a chip's pop-up says: the column's full name, the level (with its
     word in a Proficiency or Both class) or "Not assessed yet", and for a
     folder how many of its competencies have evidence and, when it isn't
     counted as one, folderAverageNote. */
  /**
   * @param {string} cid
   * @param {string} sid
   * @param {DashCol} col
   * @param {number} value
   * @param {Record<string, FvSection>} secById
   * @returns {string[]}
   */
  function stripTipLines(cid, sid, col, value, secById) {
    var sec = !col.which.groupId && secById[/** @type {string} */ (col.which.sectionId)];
    var lines = [sec ? standardTitle(sec) : col.title];
    if (value > 0) {
      var word = levelWord(cid, value);
      lines.push(formatLevel(cid, value) + (word ? ' ' + word : ''));
    } else {
      lines.push('Not assessed yet');
    }
    if (col.which.groupId) {
      var withEvidence = col.sectionIds.filter(function (secId) {
        return getSectionEvidenceCount(cid, sid, secId) > 0;
      }).length;
      lines.push(withEvidence + ' of ' + col.sectionIds.length + ' competencies with evidence');
      // How the folder counts (folderAverageNote), when it isn't counted as one.
      if (col.note) lines.push(col.note);
    }
    return lines;
  }

  /** @param {string[]} lines
   * @returns {string} */
  function _tipHtml(lines) {
    return (
      '<span class="dist-tip" aria-hidden="true"><span class="dist-tip-title">' +
      esc(lines[0]) +
      '</span>' +
      lines
        .slice(1)
        .map(function (l) {
          return '<span class="dist-tip-name">' + esc(l) + '</span>';
        })
        .join('') +
      '</span>'
    );
  }

  /* The strip: one segment per column of DashInsights.columns, tinted by the
     student's level on it. Up to CHIP_MAX columns each is a chip with its
     code; more are thin bars. data-student-tab: the student page tab a click here opens.
     `codes`: DashInsights.columnCodes for the class, worked out once a draw. */
  /**
   * @param {string} cid
   * @param {string} sid
   * @param {DashCol[]} cols
   * @param {Record<string, FvSection>} secById
   * @param {Record<string, string>} codes
   * @returns {string}
   */
  function stripHtml(cid, sid, cols, secById, codes) {
    var chips = cols.length <= CHIP_MAX;
    var html = '<div class="dash-card-strip' + (chips ? ' is-chips' : '') + '" data-student-tab="comps">';
    cols.forEach(function (col) {
      var value = _colValue(cid, sid, col);
      var r = value > 0 ? Math.max(1, Math.min(4, roundLevel(value))) : 0;
      var lines = stripTipLines(cid, sid, col, value, secById);
      var label = lines[0] + ': ' + lines.slice(1).join('. ');
      // The level's colours (and a text colour that reads on it in each
      // theme) come from .dash-card-seg.lv-N in dashboard.css.
      var cls = 'dash-card-seg' + (r ? ' lv-' + r : ' is-none');
      if (chips) {
        html +=
          '<button type="button" class="' +
          cls +
          '" data-key="' +
          esc(col.key) +
          '" aria-label="' +
          esc(label) +
          '">' +
          esc(codes[col.key] != null ? codes[col.key] : DashInsights.columnCode(cid, col)) +
          _tipHtml(lines) +
          '</button>';
      } else {
        html +=
          '<span class="' +
          cls +
          '" data-key="' +
          esc(col.key) +
          '" role="img" aria-label="' +
          esc(label) +
          '">' +
          _tipHtml(lines) +
          '</span>';
      }
    });
    return html + '</div>';
  }

  /* How many of the student's competencies (tags) have no scored work, as
     getCompletionPct counts them. */
  /**
   * @param {string} cid
   * @param {string} sid
   * @returns {number}
   */
  function unassessedCount(cid, sid) {
    return /** @type {FvTag[]} */ (getAllTags(cid)).filter(function (t) {
      return !(
        /** @type {FvScoreEntry[]} */ (getTagScores(cid, sid, t.id)).some(function (sc) {
          return sc && Number(sc.score) > 0;
        })
      );
    }).length;
  }

  /* The footer's right side: "N not assessed" when some competency has no scored work. */
  /**
   * @param {string} cid
   * @param {string} sid
   * @returns {string}
   */
  function footerRightHtml(cid, sid) {
    var n = unassessedCount(cid, sid);
    if (!n) return '';
    return (
      '<span class="dash-card-unassessed" title="' +
      esc(n + (n === 1 ? ' competency has' : ' competencies have') + ' no scored work yet') +
      '">' +
      n +
      ' not assessed</span>'
    );
  }

  /**
   * @param {string} cid
   * @param {FvStudent[]} students
   * @param {FvStudent[]} allStudents
   * @param {FvSection[]} sections
   * @param {FvAssessment[]} assessments
   * @param {Record<string, FvScoreEntry[]>} allScores
   * @param {DscFlags} flags
   * @returns {string}
   */
  function renderStudentCards(cid, students, allStudents, sections, assessments, allScores, flags) {
    var cols = DashInsights.columns(cid);
    var codes = DashInsights.columnCodes(cid, cols);
    /** @type {Record<string, FvSection>} */ var secById = {};
    /** @type {FvSection[]} */ (getSections(cid)).forEach(function (sec) {
      secById[sec.id] = sec;
    });
    var html = '<div class="dash-section">';
    if (students.length === 0 && allStudents.length === 0) {
      html +=
        '<div class="dash-empty">' +
        '<div class="dash-empty-title">No students yet</div>' +
        '<div class="dash-empty-text">Add your first student or import a class roster to get started.</div>' +
        '</div>';
    } else if (students.length === 0) {
      html +=
        '<div class="dash-empty">' +
        '<div class="dash-empty-title">No matches</div>' +
        '<div class="dash-empty-text">Try adjusting your search or filters.</div>' +
        '</div>';
    } else {
      html += '<div class="dash-grid">';
      students.forEach(function (st) {
        var overall = getOverallProficiency(cid, st.id);
        // The badge shows the grade as the class is set to grade.
        var grade = studentGradeSummary(cid, st.id);
        var op = grade.level;
        var flagged = isStudentFlagged(cid, st.id);

        // Work labelled Missing, whatever its due date.
        var missingCount = assessments.filter(function (a) {
          return getAssignmentStatus(cid, st.id, a.id) === 'NS';
        }).length;

        // Every piece of competency evidence as calc.js counts it: points
        // work as its level (18/20 is 4, not 18), Excused and 0% category
        // work left out, inside the term in view.
        var allSc = /** @type {FvTag[]} */ (getAllTags(cid))
          .reduce(function (list, t) {
            return list.concat(getCountedTagScores(cid, st.id, t.id));
          }, /** @type {DscScore[]} */ ([]))
          .filter(function (sc) {
            return sc.score > 0;
          });
        var trend = 'flat';
        if (allSc.length >= 4) {
          allSc.sort(function (a, b) {
            return (
              (a.date || '').localeCompare(b.date || '') || samePieceDateOrder(cid, a.assessmentId, b.assessmentId)
            );
          });
          var mid = Math.floor(allSc.length / 2);
          var earlyAvg =
            allSc.slice(0, mid).reduce(function (a, b) {
              return a + scoreModValue(b);
            }, 0) / mid;
          var lateAvg =
            allSc.slice(mid).reduce(function (a, b) {
              return a + scoreModValue(b);
            }, 0) /
            (allSc.length - mid);
          if (lateAvg > earlyAvg + 0.2) trend = 'up';
          else if (lateAvg < earlyAvg - 0.2) trend = 'down';
        }

        var obsText = obsLineHtml(obsSummary(getStudentQuickObs(cid, st.id), getTodayStr(), getActiveTerm(cid)));

        html +=
          '<div class="dash-card' +
          (flagged ? ' flagged' : '') +
          '" data-action="goToStudent" data-sid="' +
          st.id +
          '" data-course="' +
          cid +
          '">';

        var prof = courseGradeMode(cid) !== 'letter';
        var word = levelWord(cid, overall);
        html +=
          '<div class="dash-card-header">' +
          '<span class="dash-card-avatar" aria-hidden="true" style="background:' +
          _avatarColor(st.id) +
          '">' +
          esc(initials(st)) +
          '</span>' +
          '<div class="dash-card-info">' +
          '<div class="dash-card-name-row">' +
          '<a class="dash-card-name" role="link" tabindex="0" data-href="/student?id=' +
          st.id +
          '&course=' +
          cid +
          '" data-stop-prop="true" title="' +
          esc(displayNameWithLast(st)) +
          '">' +
          esc(displayNameWithLast(st)) +
          '</a>' +
          ((st.designations || []).length > 0
            ? (function () {
                var dh = '<div class="dash-desig-wrap">';
                var hasIep = false;
                var hasMod = false;
                (st.designations || []).forEach(function (code) {
                  var d = designationInfo(code);
                  if (!d) return;
                  dh +=
                    '<span class="dash-desig-badge' +
                    (d.level > 0 ? ' low-inc' : '') +
                    '" title="' +
                    code +
                    ' \u2014 ' +
                    d.name +
                    '">' +
                    code +
                    '</span>';
                  if (d.iep) hasIep = true;
                  if (d.modified) hasMod = true;
                });
                if (hasIep) dh += '<span class="dash-iep-tag">IEP</span>';
                if (hasMod) dh += '<span class="dash-mod-tag">MOD</span>';
                dh += '</div>';
                return dh;
              })()
            : '') +
          '</div>' +
          // No pronouns or student number here (Colin, Nov 5): the card is
          // the name, and a long name wraps to a second line instead of
          // being cut off.
          '</div>' +
          '<span class="dash-card-badge' +
          (op ? '' : ' is-none') +
          '"' +
          (op ? ' style="background:var(--score-' + op + '-bg);color:var(--score-' + op + '-text)"' : '') +
          ' role="img" aria-label="' +
          esc('Overall ' + (grade.text || 'not yet graded') + (word ? ' ' + word : '')) +
          '"' +
          (word ? ' title="' + esc(word) + '"' : '') +
          '>' +
          (prof && GLYPHS[op] ? GLYPHS[op] + ' ' : '') +
          esc(grade.text || '\u2014') +
          '</span>' +
          trendHtml(trend) +
          '</div>';

        html += stripHtml(cid, st.id, cols, secById, codes);

        // The footer: the flag at the bottom left (plan F.6), the
        // observation line, then Missing and the right-hand note.
        var flagLabel = flagged ? 'Unflag student' : 'Flag student';
        html +=
          '<div class="dash-card-footer">' +
          '<button type="button" class="dash-flag-btn' +
          (flagged ? ' is-on' : '') +
          '" data-action="toggleFlag" data-cid="' +
          cid +
          '" data-sid="' +
          st.id +
          '" data-stop-prop="true" title="' +
          flagLabel +
          '" aria-label="' +
          flagLabel +
          '" aria-pressed="' +
          flagged +
          '">' +
          (flagged ? '\u2691' : '\u2690') +
          '</button>' +
          '<div class="dash-card-obs" data-student-tab="evidence">' +
          obsText +
          '</div>' +
          (missingCount > 0
            ? '<span class="dash-card-missing" title="' +
              missingCount +
              ' labelled Missing">\u26A0\uFE0E' +
              missingCount +
              '</span>'
            : '') +
          footerRightHtml(cid, st.id) +
          '</div>';

        html += '</div>';
      });
      html += '</div>';
    }
    html += '</div>';
    return html;
  }

  /** @returns {HTMLElement[]} */
  function _cardEls() {
    return Array.prototype.slice.call(document.querySelectorAll('#main .dash-grid > .dash-card[data-sid]'));
  }

  /* ── Sliding to new places (plan B.5) ───────────────────── */
  /* Before a re-render that may move the student cards (a sort, a search):
     where each card is. The page asks only when motion is not reduced. */
  function cardsBefore() {
    var cards = _cardEls();
    if (!cards.length || typeof cards[0].getBoundingClientRect !== 'function') return null;
    /** @type {DscBefore} */ var out = { rects: {} };
    cards.forEach(function (el) {
      out.rects[/** @type {string} */ (el.getAttribute('data-sid'))] = el.getBoundingClientRect();
    });
    return out;
  }

  /* FLIP: each card that was on screen starts where it was, then slides to
     its new place (dashboard.css .is-sliding). New cards just appear. With
     Reduce Motion a card that changed place is there at once and fades up
     (it starts at 45%, and .is-sliding brings it to full). */
  /** @param {DscBefore} before */
  function slideFrom(before) {
    /** @type {HTMLElement[]} */ var placed = [];
    const calm = !!window.MotionSafety && window.MotionSafety.reduced();
    // Every new place is read before any card is moved: a read after a
    // write lays the page out again, once for each card.
    var cards = _cardEls().filter(function (el) {
      return !!before.rects[/** @type {string} */ (el.getAttribute('data-sid'))];
    });
    var rects = cards.map(function (el) {
      return el.getBoundingClientRect();
    });
    cards.forEach(function (el, n) {
      var a = before.rects[/** @type {string} */ (el.getAttribute('data-sid'))];
      var b = rects[n];
      var dx = a.left - b.left;
      var dy = a.top - b.top;
      if (!dx && !dy) return;
      el.classList.add('is-placing');
      if (calm) el.style.opacity = '0.45';
      else el.style.transform = 'translate(' + dx + 'px, ' + dy + 'px)';
      placed.push(el);
    });
    if (!placed.length) return;
    // One layout read, so the old places take before the change.
    void document.body.offsetHeight;
    placed.forEach(function (el) {
      el.classList.remove('is-placing');
      el.classList.add('is-sliding');
      el.style.transform = '';
      el.style.opacity = '';
    });
    setTimeout(function () {
      placed.forEach(function (el) {
        el.classList.remove('is-sliding');
      });
    }, 300);
  }

  return {
    renderStudentCards: renderStudentCards,
    cardsBefore: cardsBefore,
    slideFrom: slideFrom,
    obsSummary: obsSummary,
    obsWhenText: obsWhenText,
  };
})();

window.DashStudentCards = DashStudentCards; // bridge until the classic files that read it import it

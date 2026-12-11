// @ts-check
/* competency-evidence.js — The evidence drawer on a student page competency
   card (docs/DECISIONS.md, "Observations (2026-10-18)", Mockup G).

   The card's tag row opens one dated list, newest first, of that
   competency's scores and the observations linked to it (ob.competencyId is
   the learning-map tag id). A line at the top says how the level is worked
   out; "Add observation" at the bottom opens the shared capture strip with
   the student and the competency filled in.

   Nothing here computes a level. Scores come from getTagScores, the same
   list the level badge uses, so a term limits both alike. An observation's
   level is evidence only and never reaches calc.js. */
import { ObsCapture } from '../shared/obs-capture.js';
import { StudentEvidence } from './student-evidence.js';
import { esc } from '../shared/html.js';

export const CompetencyEvidence = (function () {
  'use strict';

  /* ── Pure helpers (exported for tests) ──────────────────── */

  /**
   * @param {FvObservation | null | undefined} ob
   * @returns {string}
   */
  function obDay(ob) {
    return (ob && (ob.date || (ob.created || '').slice(0, 10))) || '';
  }

  /* "3 scores · 2 observations", "1 score · 0 observations", or
     "No evidence yet" when there is neither. */
  /**
   * @param {number} scoreCount
   * @param {number} obsCount
   * @returns {string}
   */
  function countLabel(scoreCount, obsCount) {
    if (!scoreCount && !obsCount) return 'No evidence yet';
    // No "0 observations" on every row: the observations show when there are some.
    if (!obsCount) return _plural(scoreCount, 'score', 'scores');
    if (!scoreCount) return _plural(obsCount, 'observation', 'observations');
    return _plural(scoreCount, 'score', 'scores') + ' · ' + _plural(obsCount, 'observation', 'observations');
  }

  /* Whether an observation is dated inside the term (true with no term). */
  /**
   * @param {FvObservation} ob
   * @param {CevTerm | null | undefined} term
   * @returns {boolean}
   */
  function obsInTerm(ob, term) {
    if (!term || !term.startsOn || !term.endsOn) return true;
    var d = obDay(ob).slice(0, 10);
    return !!d && d >= term.startsOn && d <= term.endsOn;
  }

  /* The observations linked to one competency, limited to the term. */
  /**
   * @param {FvObservation[] | null | undefined} obs
   * @param {string} tagId
   * @param {CevTerm | null | undefined} term
   * @returns {FvObservation[]}
   */
  function tagObservations(obs, tagId, term) {
    return (obs || []).filter(function (o) {
      return o && o.competencyId === tagId && obsInTerm(o, term);
    });
  }

  /* Scores and observations on one list, newest first. On the same day the
     observations come first (they carry a time), newest of them first.
       scores   getTagScores rows (already scoped to the term), score > 0
       obs      tagObservations(...)
     → [{ kind: 'score', date, score } | { kind: 'obs', date, ob }] */
  /**
   * @param {FvScoreEntry[] | null | undefined} scores
   * @param {FvObservation[] | null | undefined} obs
   * @param {string | null | undefined} [cid]
   * @returns {CevRow[]}
   */
  function mergeEvidence(scores, obs, cid) {
    /** @type {CevRow[]} */
    var rows = [];
    (scores || []).forEach(function (s) {
      rows.push({ kind: 'score', date: (s.date || '').slice(0, 10), created: '', score: s });
    });
    (obs || []).forEach(function (o) {
      rows.push({ kind: 'obs', date: obDay(o).slice(0, 10), created: o.created || '', ob: o });
    });
    return rows
      .map(function (r, i) {
        r._i = i;
        return r;
      })
      .sort(function (a, b) {
        if (a.date !== b.date) return a.date < b.date ? 1 : -1;
        if (a.kind !== b.kind) return a.kind === 'obs' ? -1 : 1;
        if (a.created !== b.created)
          return /** @type {string} */ (a.created) < /** @type {string} */ (b.created) ? 1 : -1;
        // Same-day scores: the piece made later first, as calc.js counts it.
        if (a.kind === 'score' && cid != null) {
          var made = samePieceDateOrder(
            cid,
            /** @type {string} */ (/** @type {CevScoreRow} */ (b).score.assessmentId),
            /** @type {string} */ (a.score.assessmentId),
          );
          if (made) return made;
        }
        return /** @type {number} */ (a._i) - /** @type {number} */ (b._i);
      })
      .map(function (r) {
        delete r._i;
        delete r.created;
        return r;
      });
  }

  /* The drawer's top line, from what the page already shows: the class's
     method ("Most recent score") and the override, if any.
       levelText   the override's level as the class shows it ("Extending") */
  /**
   * @param {string | null | undefined} methodLabel
   * @param {CevOverride | null | undefined} override
   * @param {string} [levelText]
   * @returns {string}
   */
  function explainText(methodLabel, override, levelText) {
    var out = 'Competency level: ' + (methodLabel || 'Most recent score') + '.';
    if (override && override.level > 0) {
      var reason = String(override.reason || '').trim();
      out += ' Overridden to ' + (levelText || String(override.level)) + (reason ? ': ' + reason : '') + '.';
    }
    return out;
  }

  /**
   * @param {unknown} text
   * @returns {string}
   */
  function firstLine(text) {
    return String(text || '')
      .split('\n')[0]
      .trim();
  }

  /* ── Data for one card ──────────────────────────────────── */

  /**
   * @param {FvObservation} ob
   * @returns {boolean}
   */
  function isHidden(ob) {
    return typeof StudentEvidence !== 'undefined' && StudentEvidence.isPending && StudentEvidence.isPending(ob.id);
  }

  /* What the drawer lists for a student's competency, scoped like the badge. */
  /**
   * @param {string} cid
   * @param {string} sid
   * @param {string} tagId
   * @returns {CevEvidence}
   */
  function evidenceFor(cid, sid, tagId) {
    var term = typeof getActiveTerm === 'function' ? getActiveTerm(cid) : null;
    var scores = /** @type {FvScoreEntry[]} */ (getTagScores(cid, sid, tagId)).filter(function (s) {
      return /** @type {number} */ (s.score) > 0;
    });
    var obs = tagObservations(/** @type {FvObservation[]} */ (getStudentQuickObs(cid, sid)), tagId, term).filter(
      function (o) {
        return !isHidden(o);
      },
    );
    return { scores: scores, obs: obs, rows: mergeEvidence(scores, obs, cid) };
  }

  /* ── HTML ───────────────────────────────────────────────── */

  /**
   * @param {string} cid
   * @param {number} level
   * @returns {string}
   */
  function overrideLevelText(cid, level) {
    var word = typeof levelWord === 'function' ? levelWord(cid, level) : '';
    return word || formatLevel(cid, level);
  }

  // html-safe: titles and criterion names are escaped; ids, levels, dates and PROF_COLORS are ours.
  /**
   * @param {string} cid
   * @param {string} sid
   * @param {FvScoreEntry} sc
   * @param {Record<string, FvAssessment>} assessMap
   * @returns {string}
   */
  function scoreRowHtml(cid, sid, sc, assessMap) {
    var assess = assessMap[/** @type {string} */ (sc.assessmentId)];
    var sColor = /** @type {Record<number, string>} */ (PROF_COLORS)[sc.level || sc.score] || PROF_COLORS[0];
    var href = assess ? '/assignments?course=' + cid + '&open=' + assess.id + '&student=' + sid : '';
    var title = assess ? esc(assess.title) : 'Unknown';
    // A rubric criterion's score names its criterion: two on one competency
    // are two pieces of evidence.
    if (sc.criterionName) title += ' \u00b7 ' + esc(sc.criterionName);
    return (
      '<li class="ced-item"><a class="tag-assess-row"' +
      (href ? ' role="link" tabindex="0" data-href="' + href + '"' : '') +
      ' title="Open in Assignments">' +
      '<span class="tag-assess-pip" style="background:' +
      sColor +
      '">' +
      (sc.level ? formatScoreLevel(sc.level, sc.mod) : sc.score || '—') +
      '</span>' +
      '<span class="tag-assess-title">' +
      title +
      '</span>' +
      '<span class="tag-assess-date">' +
      formatDate(sc.date) +
      '</span>' +
      '</a></li>'
    );
  }

  /**
   * @param {FvObservation} ob
   * @returns {string}
   */
  function obsRowHtml(ob) {
    var full = String(ob.text || '').trim();
    var first = firstLine(full);
    var s = ob.sentiment && /** @type {ObsCapLabelMap} */ (OBS_SENTIMENTS)[ob.sentiment];
    var label =
      'Observation, ' +
      formatDate(obDay(ob)) +
      (s ? ', ' + s.label : '') +
      (isPrivateObservation(ob) ? ', Private' : '') +
      ': ' +
      full +
      '. Show in Evidence.';
    return (
      '<li class="ced-item"><button type="button" class="tag-assess-row ced-obs-row" data-ced="jump" data-obid="' +
      esc(ob.id) +
      '"' +
      (ob.sentiment ? ' data-sentiment="' + esc(ob.sentiment) + '"' : '') +
      ' title="' +
      esc(full) +
      '" aria-label="' +
      esc(label) +
      '">' +
      '<span class="ced-obs-mark" aria-hidden="true"></span>' +
      '<span class="ced-obs-main">' +
      (typeof ObsCard !== 'undefined' ? ObsCard.typePillHtml(ob.sentiment) : '') +
      obsPrivateLabelHtml(ob) +
      '<span class="ced-obs-text"><span class="ced-obs-first">' +
      esc(first) +
      '</span><span class="ced-obs-full">' +
      esc(full) +
      '</span></span>' +
      '</span>' +
      '<span class="tag-assess-date">' +
      formatDate(obDay(ob)) +
      '</span>' +
      '</button></li>'
    );
  }

  // html-safe: rows from scoreRowHtml and obsRowHtml, which escape every title, note and label.
  /**
   * @param {string} cid
   * @param {string} sid
   * @param {CevEvidence} ev
   * @param {Record<string, FvAssessment>} assessMap
   * @returns {string}
   */
  function listHtml(cid, sid, ev, assessMap) {
    if (!ev.rows.length) return '<li class="ced-empty">No evidence yet</li>';
    return ev.rows
      .map(function (r) {
        return r.kind === 'score' ? scoreRowHtml(cid, sid, r.score, assessMap) : obsRowHtml(r.ob);
      })
      .join('');
  }

  /**
   * @param {string} cid
   * @returns {Record<string, FvAssessment>}
   */
  function assessMapFor(cid) {
    /** @type {Record<string, FvAssessment>} */
    var map = {};
    /** @type {FvAssessment[]} */ (getAssignedAssessments(cid) || []).forEach(function (a) {
      map[a.id] = a;
    });
    return map;
  }

  /* The drawer under a card's tag row: the explanation, the list, and
     the Add observation slot. `id` ties it to the row's aria-controls.
     opts (all optional): ev, the card's evidenceFor already worked out;
     map, the class's assessments by id; later, true for a closed drawer,
     drawn empty and built by fill() when its row is opened. */
  /**
   * @param {string} cid
   * @param {string} sid
   * @param {FvSection} sec
   * @param {FvTag} tag
   * @param {string} id
   * @param {CevDrawerOpts} [opts]
   * @returns {string}
   */
  function drawerHtml(cid, sid, sec, tag, id, opts) {
    var o = opts || {};
    return (
      '<div class="tag-detail ced" id="' +
      esc(id) +
      '" data-tagid="' +
      esc(tag.id) +
      '" data-secid="' +
      esc(sec.id) +
      '"' +
      (o.later ? ' data-ced-later>' : '>' + innerHtml(cid, sid, sec, tag, o.ev, o.map)) +
      '</div>'
    );
  }

  // html-safe: the explanation and the label through esc; the list from listHtml, which escapes its rows.
  /**
   * @param {string} cid
   * @param {string} sid
   * @param {FvSection} sec
   * @param {FvTag} tag
   * @param {CevEvidence} [ev]
   * @param {Record<string, FvAssessment>} [map]
   * @returns {string}
   */
  function innerHtml(cid, sid, sec, tag, ev, map) {
    ev = ev || evidenceFor(cid, sid, tag.id);
    var override = getSectionOverride(cid, sid, sec.id);
    return (
      '<div class="ced-explain">' +
      esc(
        explainText(
          describeCalcMethod(cid),
          override,
          override && override.level > 0 ? overrideLevelText(cid, override.level) : '',
        ),
      ) +
      '</div>' +
      '<ul class="ced-list" aria-label="Evidence for ' +
      esc(tag.label) +
      ', newest first">' +
      listHtml(cid, sid, ev, map || assessMapFor(cid)) +
      '</ul>' +
      '<div class="ced-capture" data-ced-slot></div>' +
      '<div class="ced-foot">' +
      '<button type="button" class="ced-add-btn" data-ced="add">Add observation</button>' +
      '<button type="button" class="ced-done-btn" data-ced="done" hidden>Done</button>' +
      '</div>'
    );
  }

  /* The count on the tag row (ev: the card's evidenceFor, when worked out already). */
  /**
   * @param {string} cid
   * @param {string} sid
   * @param {string} tagId
   * @param {CevEvidence} [ev]
   * @returns {string}
   */
  function rowCount(cid, sid, tagId, ev) {
    ev = ev || evidenceFor(cid, sid, tagId);
    return countLabel(ev.scores.length, ev.obs.length);
  }

  /* ── Live drawers ───────────────────────────────────────── */

  /** @type {string | null} */ var _cid = null;
  /** @type {string | null} */ var _sid = null;
  /** @type {HTMLElement | null} */ var _root = null;
  /** @type {(() => void) | null} */ var _onAdd = null;
  /** @type {{ destroy(): void, mount(el: Element | null): void, focus(): void } | null} */ var _capture = null;
  /** @type {string | null} */ var _captureTag = null;

  /** @returns {HTMLElement[]} */
  function drawers() {
    return _root ? Array.prototype.slice.call(_root.querySelectorAll('.ced[data-tagid]')) : [];
  }

  /**
   * @param {HTMLElement} drawer
   * @returns {Element | null}
   */
  function rowFor(drawer) {
    return _root && _root.querySelector('.dash-tag-row[aria-controls="' + drawer.id + '"]');
  }

  /* Build a drawer drawn closed (drawerHtml's later), from the data layer,
     as it opens. A drawer already built is left as it is. */
  /**
   * @param {HTMLElement | null} drawer
   * @returns {void}
   */
  function fill(drawer) {
    if (!drawer || !drawer.hasAttribute('data-ced-later') || !_cid) return;
    var secId = drawer.getAttribute('data-secid');
    var tagId = drawer.getAttribute('data-tagid');
    var sec = /** @type {FvSection[]} */ (getSections(_cid) || []).find(function (x) {
      return x.id === secId;
    });
    var tag =
      sec &&
      (sec.tags || []).find(function (t) {
        return t.id === tagId;
      });
    if (!tag) return;
    drawer.removeAttribute('data-ced-later');
    // html-safe: innerHtml escapes the explanation and the label, and listHtml every row.
    drawer.innerHTML = innerHtml(_cid, /** @type {string} */ (_sid), /** @type {FvSection} */ (sec), tag);
  }

  /* Redraw every drawer's list and its row's count from the data layer. */
  function refresh() {
    if (!_root) return;
    var assessMap = assessMapFor(/** @type {string} */ (_cid));
    drawers().forEach(function (d) {
      var tagId = /** @type {string} */ (d.getAttribute('data-tagid'));
      var ev = evidenceFor(/** @type {string} */ (_cid), /** @type {string} */ (_sid), tagId);
      var list = d.querySelector('.ced-list');
      // html-safe: this file's listHtml escapes every title, note and label.
      if (list) list.innerHTML = listHtml(/** @type {string} */ (_cid), /** @type {string} */ (_sid), ev, assessMap);
      var row = rowFor(d);
      var count = row && row.querySelector('.dash-tag-evidence');
      if (count) count.textContent = countLabel(ev.scores.length, ev.obs.length);
    });
  }

  /**
   * @param {HTMLElement} drawer
   * @param {boolean} open
   * @returns {void}
   */
  function setCaptureOpen(drawer, open) {
    var add = /** @type {HTMLElement | null} */ (drawer.querySelector('[data-ced="add"]'));
    var done = /** @type {HTMLElement | null} */ (drawer.querySelector('[data-ced="done"]'));
    if (add) add.hidden = open;
    if (done) done.hidden = !open;
  }

  function closeCapture() {
    if (_capture) _capture.destroy();
    _capture = null;
    _captureTag = null;
    drawers().forEach(function (d) {
      setCaptureOpen(d, false);
    });
  }

  /**
   * @param {HTMLElement} drawer
   * @returns {void}
   */
  function openCapture(drawer) {
    var tagId = drawer.getAttribute('data-tagid');
    if (_capture && _captureTag !== tagId) closeCapture();
    var cid = /** @type {string} */ (_cid);
    var sid = /** @type {string} */ (_sid);
    if (!_capture) {
      _capture = ObsCapture.create({
        cid: cid,
        idPrefix: 'ced-',
        students: [sid],
        lockStudents: true,
        competencyId: tagId,
        draftKey: 'competency|' + sid + '|' + tagId,
        placeholder: 'What did you notice?',
        onAdd: function () {
          if (_cid !== cid || _sid !== sid) return;
          refresh();
          if (typeof _onAdd === 'function') _onAdd();
        },
      });
      _captureTag = tagId;
    }
    /** @type {NonNullable<typeof _capture>} */ (_capture).mount(drawer.querySelector('[data-ced-slot]'));
    setCaptureOpen(drawer, true);
    /** @type {NonNullable<typeof _capture>} */ (_capture).focus();
  }

  /** @param {MouseEvent} e */
  function onClick(e) {
    // A closed drawer's row, pressed: the drawer is built before the page opens it.
    var row =
      /** @type {Element} */ (e.target).closest &&
      /** @type {Element} */ (e.target).closest('.dash-tag-row[aria-controls]');
    if (row && _root && _root.contains(row))
      fill(document.getElementById(/** @type {string} */ (row.getAttribute('aria-controls'))));
    var el = /** @type {Element} */ (e.target).closest && /** @type {Element} */ (e.target).closest('[data-ced]');
    if (!el || !_root || !_root.contains(el)) return;
    var drawer = /** @type {HTMLElement | null} */ (el.closest('.ced'));
    if (!drawer) return;
    var act = el.getAttribute('data-ced');
    if (act === 'add') {
      e.preventDefault();
      openCapture(drawer);
    } else if (act === 'done') {
      e.preventDefault();
      closeCapture();
      var add = /** @type {HTMLElement | null} */ (drawer.querySelector('[data-ced="add"]'));
      if (add) add.focus();
    } else if (act === 'jump') {
      e.preventDefault();
      if (typeof StudentEvidence !== 'undefined')
        StudentEvidence.jumpTo(/** @type {string} */ (el.getAttribute('data-obid')));
    }
  }

  /* Wire the drawers the page just drew inside `root`. Called after every
     page render; an open capture strip moves into its drawer's new slot,
     keeping its text. opts.onAdd runs after an observation is added. */
  /**
   * @param {string} cid
   * @param {string} sid
   * @param {HTMLElement | null} root
   * @param {{ onAdd?: () => void }} [opts]
   * @returns {void}
   */
  function mount(cid, sid, root, opts) {
    if (_cid !== cid || _sid !== sid) closeCapture();
    if (_root && _root !== root) _root.removeEventListener('click', onClick);
    _cid = cid;
    _sid = sid;
    _onAdd = (opts && opts.onAdd) || null;
    if (!root) return;
    if (_root !== root) root.addEventListener('click', onClick);
    _root = root;
    if (_capture) {
      var d = drawers().find(function (x) {
        return x.getAttribute('data-tagid') === _captureTag;
      });
      if (d) {
        fill(d);
        _capture.mount(d.querySelector('[data-ced-slot]'));
        setCaptureOpen(d, true);
      } else closeCapture();
    }
  }

  function destroy() {
    closeCapture();
    if (_root) _root.removeEventListener('click', onClick);
    _root = null;
  }

  return {
    drawerHtml: drawerHtml,
    rowCount: rowCount,
    evidenceFor: evidenceFor,
    fill: fill,
    mount: mount,
    refresh: refresh,
    destroy: destroy,
    _helpers: {
      countLabel: countLabel,
      obsInTerm: obsInTerm,
      tagObservations: tagObservations,
      mergeEvidence: mergeEvidence,
      explainText: explainText,
    },
  };
})();

window.CompetencyEvidence = CompetencyEvidence; // bridge until the classic files that read it import it

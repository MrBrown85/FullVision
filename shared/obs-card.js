// @ts-check
/* obs-card.js — One observation card, as the Observations page and the
   student page's Evidence panel show it.

   ObsCard.context(cid, opts) gathers what a card needs from the whole class
   (which observations a report quotes, which were one capture for several
   students). Build it once per list and pass it to ObsCard.html(ob, ctx). */
import { ObsCapture } from './obs-capture.js';

export const ObsCard = (function () {
  'use strict';

  var TRASH_SVG =
    '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 01-2 2H8a2 2 0 01-2-2L5 6"/><path d="M10 11v6M14 11v6"/><path d="M9 6V4a1 1 0 011-1h4a1 1 0 011 1v2"/></svg>';

  /* ── Pure helpers (exported for tests) ──────────────────── */

  /* sid|obId → sorted term numbers whose rating quotes that observation
     (term ratings are keyed 'term-N'; mentionObs holds observation ids). */
  /**
   * @param {OcTermRatings | null | undefined} termRatings
   * @returns {Record<string, number[]>}
   */
  function quotedIndex(termRatings) {
    /** @type {Record<string, number[]>} */
    var out = {};
    Object.keys(termRatings || {}).forEach(function (sid) {
      var byTerm = /** @type {OcTermRatings} */ (termRatings)[sid] || {};
      Object.keys(byTerm).forEach(function (termId) {
        var ids = (byTerm[termId] && byTerm[termId].mentionObs) || [];
        var m = String(termId).match(/(\d+)$/);
        var n = m ? Number(m[1]) : null;
        ids.forEach(function (id) {
          var k = sid + '|' + id;
          if (!out[k]) out[k] = [];
          if (n != null && out[k].indexOf(n) < 0) out[k].push(n);
        });
      });
    });
    Object.keys(out).forEach(function (k) {
      out[k].sort(function (a, b) {
        return a - b;
      });
    });
    return out;
  }

  /* "Quoted in Report 1", "Quoted in Reports 1 and 2", or "Quoted" when the
     class has no reporting terms. Null when not quoted. */
  /**
   * @param {number[] | null | undefined} termNums
   * @param {boolean} hasTerms
   * @returns {string | null}
   */
  function quotedLabel(termNums, hasTerms) {
    if (!termNums) return null;
    if (!hasTerms || !termNums.length) return 'Quoted';
    if (termNums.length === 1) return 'Quoted in Report ' + termNums[0];
    return 'Quoted in Reports ' + termNums.slice(0, -1).join(', ') + ' and ' + termNums[termNums.length - 1];
  }

  /* A multi-student capture is one row per student with the same text and
     the same minute. Key → student ids, in feed order. */
  /**
   * @param {FvObservation} ob
   * @returns {string}
   */
  function captureKey(ob) {
    return (ob.text || '').trim() + '|' + (ob.created || '').slice(0, 16);
  }
  /**
   * @param {FvObservation[]} obs
   * @returns {Record<string, (string | undefined)[]>}
   */
  function sameCaptureIndex(obs) {
    /** @type {Record<string, (string | undefined)[]>} */
    var out = {};
    obs.forEach(function (ob) {
      var k = captureKey(ob);
      if (!out[k]) out[k] = [];
      if (out[k].indexOf(ob.studentId) < 0) out[k].push(ob.studentId);
    });
    return out;
  }

  /* "with Sofia Bianchi", "with Sofia Bianchi and Ines Lamba",
     "with Sofia Bianchi, Ines Lamba and 2 others". */
  /**
   * @param {string[]} names
   * @returns {string}
   */
  function withLabel(names) {
    if (!names.length) return '';
    if (names.length === 1) return 'with ' + names[0];
    if (names.length === 2) return 'with ' + names[0] + ' and ' + names[1];
    if (names.length === 3) return 'with ' + names[0] + ', ' + names[1] + ' and ' + names[2];
    return 'with ' + names[0] + ', ' + names[1] + ' and ' + (names.length - 2) + ' others';
  }

  /**
   * @param {FvObservation} ob
   * @returns {boolean}
   */
  function isLinked(ob) {
    var ac = ob.assignmentContext;
    return !!(ac && (ac.assessmentId || ac.assessmentTitle));
  }

  /**
   * @param {string} cid
   * @param {FvObservation} ob
   * @returns {string}
   */
  function assessmentTitle(cid, ob) {
    var ac = ob.assignmentContext;
    if (!ac) return '';
    if (ac.assessmentTitle) return ac.assessmentTitle;
    if (!ac.assessmentId) return '';
    var a = /** @type {FvAssessment[]} */ (getAssignedAssessments(cid) || []).find(function (x) {
      return x.id === /** @type {{ assessmentId: string }} */ (ac).assessmentId;
    });
    return a ? a.title || '' : '';
  }

  /* ── Card pieces ────────────────────────────────────────── */

  /**
   * @param {FvObservation} ob
   * @returns {Date}
   */
  function _date(ob) {
    return new Date(ob.created || obDay(ob) + 'T12:00:00');
  }

  /* One formatter each, made once: a formatter is slow to make, and a list
     dates every card. */
  /** @type {Record<string, OcFormatter>} */
  var _fmts = {};
  /**
   * @param {string} key
   * @param {Intl.DateTimeFormatOptions} opts
   * @returns {OcFormatter}
   */
  function _format(key, opts) {
    // An unreadable date reads "Invalid Date", as toLocaleDateString gave, not a thrown error.
    if (!_fmts[key]) {
      var f = new Intl.DateTimeFormat('en-CA', opts);
      _fmts[key] = {
        /** @param {Date} d */
        format: function (d) {
          return isNaN(/** @type {number} */ (/** @type {unknown} */ (d))) ? 'Invalid Date' : f.format(d);
        },
      };
    }
    return _fmts[key];
  }
  // The same, for other lists (the Observations page's day headings and filter dates).
  /**
   * @param {Intl.DateTimeFormatOptions} opts
   * @returns {Intl.DateTimeFormat}
   */
  function dateFormat(opts) {
    // Callers only read .format; the declared global type says a full DateTimeFormat.
    return /** @type {Intl.DateTimeFormat} */ (/** @type {unknown} */ (_format(JSON.stringify(opts), opts)));
  }

  /* "12:00 p.m." The feed's day header carries the date. */
  /**
   * @param {FvObservation} ob
   * @returns {string}
   */
  function cardTime(ob) {
    if (!ob.created) return '';
    return _format('time', { hour: 'numeric', minute: '2-digit' }).format(_date(ob));
  }

  /* "Fri, Oct 16 · 12:00 p.m." for lists without day headers; "Fri, Oct 16"
     with dayOnly. */
  /**
   * @param {FvObservation} ob
   * @param {boolean} [dayOnly]
   * @returns {string}
   */
  function cardWhen(ob, dayOnly) {
    var d = _date(ob);
    var day =
      d.getFullYear() !== new Date().getFullYear()
        ? _format('dayYear', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' }).format(d)
        : _format('day', { weekday: 'short', month: 'short', day: 'numeric' }).format(d);
    var t = dayOnly ? '' : cardTime(ob);
    return t ? day + ' · ' + t : day;
  }

  /* The type as a solid word block in the proficiency colours, a fixed
     74 px column so names line up. An untyped note is an empty outline. */
  /**
   * @param {string | null | undefined} sentiment
   * @param {boolean} [asFilter]
   * @returns {string}
   */
  function typeBlockHtml(sentiment, asFilter) {
    var s = sentiment && /** @type {ObsCapLabelMap} */ (OBS_SENTIMENTS)[sentiment];
    if (!s) return '<span class="obs-type obs-type-none" aria-hidden="true"></span>';
    // On the Observations page the block is a button that sets the Type filter (obs-toolbar.js).
    if (asFilter)
      return (
        '<button type="button" class="obs-type" data-sentiment="' +
        sentiment +
        '" data-action="obsPickType" data-value="' +
        sentiment +
        '" data-stop-prop="true" title="Filter by ' +
        esc(s.label) +
        '" aria-label="Filter by ' +
        esc(s.label) +
        '">' +
        esc(s.label) +
        '</button>'
      );
    return '<span class="obs-type" data-sentiment="' + sentiment + '">' + esc(s.label) + '</span>';
  }

  /**
   * @param {string | null | undefined} sentiment
   * @returns {string}
   */
  function typePillHtml(sentiment) {
    var s = sentiment && /** @type {ObsCapLabelMap} */ (OBS_SENTIMENTS)[sentiment];
    if (!s) return '';
    return '<span class="obs-pill obs-pill-type" data-sentiment="' + sentiment + '">' + esc(s.label) + '</span>';
  }

  /* "Friday, Oct 16" (or Today / Yesterday) and the day's count. */
  /**
   * @param {string} label
   * @param {number} count
   * @returns {string}
   */
  function dayHeaderHtml(label, count) {
    return (
      '<div class="obs-feed-date-label"><span>' +
      esc(label) +
      '</span><span class="obs-feed-date-count">' +
      count +
      (count === 1 ? ' observation' : ' observations') +
      '</span></div>'
    );
  }

  /* ── Editor pieces (the edit window and the capture strip) ── */

  /* The folder band: the four types as tabs, the chosen one filled, and
     a note at the right. Clicking the chosen tab again clears it.
     opts: value, action (data-action on each tab), right (text),
           tabAttrs(key) (extra attributes per tab, replacing action). */
  /**
   * @param {OcBandOpts} opts
   * @returns {string}
   */
  function typeBandHtml(opts) {
    var out = '<div class="obs-band" role="group" aria-label="Type">';
    Object.keys(OBS_SENTIMENTS).forEach(function (k) {
      var on = opts.value === k;
      out +=
        '<button type="button" class="obs-band-tab' +
        (on ? ' on' : '') +
        '" data-sentiment="' +
        k +
        '" aria-pressed="' +
        on +
        '" ' +
        (opts.tabAttrs ? opts.tabAttrs(k) : 'data-action="' + opts.action + '" data-value="' + k + '"') +
        '>' +
        esc(/** @type {ObsCapLabelMap} */ (OBS_SENTIMENTS)[k].label) +
        '</button>';
    });
    if (opts.right) out += '<span class="obs-band-right">' + esc(opts.right) + '</span>';
    return out + '</div>';
  }

  /**
   * @param {Element | null | undefined} root
   * @param {unknown} value
   * @returns {void}
   */
  function syncTypeBand(root, value) {
    if (!root || !root.querySelectorAll) return;
    root.querySelectorAll('.obs-band-tab').forEach(function (b) {
      var on = b.getAttribute('data-sentiment') === value;
      b.classList.toggle('on', on);
      b.setAttribute('aria-pressed', String(on));
    });
  }

  /* The context menu: "Independent ▾" when set, "+ Context ▾" when not;
     open, a short list of the five contexts with None last.
     opts: id, value, open, labelledBy, toggleAction, pickAction,
           toggleAttrs / pickAttrs(key) (replacing the actions). */
  /**
   * @param {OcMenuOpts} opts
   * @returns {string}
   */
  function contextMenuHtml(opts) {
    var info = opts.value && /** @type {ObsCapLabelMap} */ (OBS_CONTEXTS)[opts.value];
    var out =
      '<div class="obs-menu-wrap"><button type="button" class="obs-menu-btn' +
      (info ? '' : ' empty') +
      '" id="' +
      opts.id +
      '-btn" aria-haspopup="menu" aria-expanded="' +
      !!opts.open +
      '"' +
      (opts.labelledBy ? ' aria-labelledby="' + opts.labelledBy + ' ' + opts.id + '-btn"' : '') +
      ' ' +
      (opts.toggleAttrs || 'data-action="' + opts.toggleAction + '"') +
      '>' +
      (info ? esc(info.label) : '+ Context') +
      '<span class="obs-menu-car" aria-hidden="true">▾</span></button>';
    if (opts.open) {
      out += '<div class="obs-menu" role="menu" id="' + opts.id + '-menu">';
      Object.keys(OBS_CONTEXTS)
        .concat([''])
        .forEach(function (k) {
          var on = k ? opts.value === k : !info;
          out +=
            '<button type="button" role="menuitemradio" class="obs-menu-item' +
            (on ? ' on' : '') +
            (k ? '' : ' obs-menu-none') +
            '" aria-checked="' +
            on +
            '" tabindex="-1" ' +
            (opts.pickAttrs ? opts.pickAttrs(k) : 'data-action="' + opts.pickAction + '" data-value="' + k + '"') +
            '>' +
            (k ? esc(/** @type {ObsCapLabelMap} */ (OBS_CONTEXTS)[k].label) : 'None') +
            '</button>';
        });
      out += '</div>';
    }
    return out + '</div>';
  }

  /**
   * @param {Element | null | undefined} root
   * @returns {void}
   */
  function focusContextMenu(root) {
    var menu = root && root.querySelector('.obs-menu');
    if (!menu) return;
    var item = /** @type {HTMLElement | null} */ (
      menu.querySelector('.obs-menu-item.on') || menu.querySelector('.obs-menu-item')
    );
    if (item) item.focus();
  }

  /* Arrow keys, Home and End move through an open menu. True if handled. */
  /**
   * @param {KeyboardEvent} e
   * @param {Element | null | undefined} root
   * @returns {boolean}
   */
  function contextMenuKey(e, root) {
    var menu = root && root.querySelector('.obs-menu');
    if (!menu) return false;
    /** @type {HTMLElement[]} */
    var items = Array.prototype.slice.call(menu.querySelectorAll('.obs-menu-item'));
    var i = items.indexOf(/** @type {HTMLElement} */ (document.activeElement));
    /** @type {HTMLElement | null} */ var next = null;
    if (e.key === 'ArrowDown') next = items[(i + 1) % items.length];
    else if (e.key === 'ArrowUp') next = items[(i - 1 + items.length) % items.length];
    else if (e.key === 'Home') next = items[0];
    else if (e.key === 'End') next = items[items.length - 1];
    if (!next) return false;
    e.preventDefault();
    next.focus();
    return true;
  }

  /* opts.hidden: obId → truthy for observations the list is hiding (a
     delete waiting on its Undo toast); they do not count as "with …".
     opts.all: getAllQuickObs(cid), when the caller has it already. */
  /**
   * @param {string} cid
   * @param {OcContextOpts} [opts]
   * @returns {OcContext}
   */
  function context(cid, opts) {
    opts = opts || {};
    /** @type {Record<string, unknown>} */
    var hidden = opts.hidden || {};
    /** @type {Record<string, FvStudent>} */
    var studentsById = {};
    /** @type {FvStudent[]} */ (getStudents(cid) || []).forEach(function (s) {
      studentsById[s.id] = s;
    });
    return {
      cid: cid,
      quoted: quotedIndex(/** @type {OcTermRatings} */ (getTermRatings(cid))),
      hasTerms: getReportingTerms(cid).length > 0,
      sameCapture: sameCaptureIndex(
        /** @type {FvObservation[]} */ (opts.all || getAllQuickObs(cid)).filter(function (o) {
          return !hidden[o.id];
        }),
      ),
      studentsById: studentsById,
    };
  }

  /* Everything a card shows besides the type block and the note, so the
     desktop and phone cards read the same. */
  /**
   * @param {FvObservation} ob
   * @param {OcContext} ctx
   * @returns {OcParts}
   */
  function parts(ob, ctx) {
    var byId = ctx.studentsById || {};
    var s = byId[/** @type {string} */ (ob.studentId)];
    var others = /** @type {string[]} */ (
      (ctx.sameCapture[captureKey(ob)] || [])
        .filter(function (sid) {
          return sid !== ob.studentId;
        })
        .map(function (sid) {
          return byId[/** @type {string} */ (sid)] ? displayName(byId[/** @type {string} */ (sid)]) : null;
        })
        .filter(Boolean)
    );
    var ctxInfo = ob.context && /** @type {ObsCapLabelMap} */ (OBS_CONTEXTS)[ob.context];
    return {
      name: s ? displayName(s) : /** @type {string} */ (ob.studentId),
      withText: withLabel(others),
      quoted: quotedLabel(ctx.quoted[ob.studentId + '|' + ob.id], ctx.hasTerms),
      private: isPrivateObservation(ob),
      context: ctxInfo ? ctxInfo.label : '',
      assessment: isLinked(ob) ? assessmentTitle(ctx.cid, ob) || 'Assessment' : '',
    };
  }

  /* The meta line: context (lightest), a linked assessment, a linked
     competency, the tags with their dots, and "Quoted in Report N" as a
     stamp at the right. Empty when there is nothing to show. */
  /**
   * @param {FvObservation} ob
   * @param {OcContext} ctx
   * @param {OcParts} p
   * @param {boolean} [asFilter]
   * @returns {string}
   */
  function metaHtml(ob, ctx, p, asFilter) {
    var tags = /** @type {string[]} */ (ob.dims || [])
      .map(function (t) {
        var dot = '<span class="dim-dot" style="background:' + obsTagColor(t) + '"></span>' + esc(resolveTag(t).label);
        // On the Observations page a tag is a button that toggles that tag's filter.
        return asFilter
          ? '<button type="button" class="obs-card-dim" data-action="obsPickTag" data-value="' +
              esc(t) +
              '" data-stop-prop="true" title="Filter by this tag">' +
              dot +
              '</button>'
          : '<span class="obs-card-dim">' + dot + '</span>';
      })
      .join('');
    var out =
      obsPrivateLabelHtml(ob) +
      (p.context ? '<span class="obs-card-context">' + esc(p.context) + '</span>' : '') +
      (p.assessment ? '<span class="obs-card-assessment">' + esc(p.assessment) + '</span>' : '') +
      ObsCapture.linkPillsHtml(ctx.cid, ob, 'obs-card-link') +
      (tags ? '<span class="obs-card-dims">' + tags + '</span>' : '') +
      (p.quoted ? '<span class="obs-card-quoted">' + esc(p.quoted) + '</span>' : '');
    return out ? '<div class="obs-card-meta">' + out + '</div>' : '';
  }

  /* opts:
       showStudent   the student's name leads the card (default true)
       action        data-action on the card ('openFocus' by default; null for none)
       when          'time' (default; under a day header), 'date' (date and
                     time) or 'day' (the date alone)
       readOnly      no delete button (the Term Questionnaire's lists)
       tabindex      the card's tabindex instead of 0 (with an action) or -1
       className     more classes on the card
       title         the card's tooltip
       veiled        the note's words stay off the screen behind a Show
                     button (a private note on the student page, where the
                     student may be looking)
       followUps     the follow-ups strip at the foot (the Observations
                     page's log: shared/obs-follow-ups.js)
       filters       the type block and the tags are buttons that set that
                     filter (the Observations page's log: obs-toolbar.js) */
  /**
   * @param {FvObservation} ob
   * @param {OcContext} ctx
   * @param {OcHtmlOpts} [opts]
   * @returns {string}
   */
  function html(ob, ctx, opts) {
    opts = opts || {};
    var showStudent = opts.showStudent !== false;
    var action = opts.action === undefined ? 'openFocus' : opts.action;
    var p = parts(ob, ctx);
    var when = opts.when === 'date' || opts.when === 'day' ? cardWhen(ob, opts.when === 'day') : cardTime(ob);
    var tab = opts.tabindex != null ? Number(opts.tabindex) : action ? 0 : -1;

    return (
      '<div class="obs-card' +
      (opts.className ? ' ' + esc(opts.className) : '') +
      '"' +
      (action ? ' data-action="' + action + '"' : '') +
      ' tabindex="' +
      tab +
      '"' +
      (opts.title ? ' title="' + esc(opts.title) + '"' : '') +
      ' data-sid="' +
      ob.studentId +
      '" data-obid="' +
      ob.id +
      '"' +
      (ob.sentiment ? ' data-sentiment="' + ob.sentiment + '"' : '') +
      '>' +
      typeBlockHtml(ob.sentiment, opts.filters) +
      '<div class="obs-card-main"><div class="obs-card-header">' +
      (showStudent ? '<span class="obs-card-student">' + esc(p.name) + '</span>' : '') +
      (p.withText ? '<span class="obs-card-with">' + esc(p.withText) + '</span>' : '') +
      (when ? '<span class="obs-card-time">' + esc(when) + '</span>' : '') +
      '</div>' +
      (opts.veiled
        ? '<div class="obs-card-text obs-card-veiled">Hidden on screen. <button type="button" class="obs-card-reveal" data-reveal-obid="' +
          esc(ob.id) +
          '" data-stop-prop="true">Show</button></div>'
        : '<div class="obs-card-text">' + esc(ob.text) + '</div>') +
      metaHtml(ob, ctx, p, opts.filters) +
      (opts.followUps && window.ObsFollowUps ? ObsFollowUps.cardHtml(ctx.cid, ob) : '') +
      '</div>' +
      (opts.readOnly
        ? ''
        : '<button type="button" class="obs-card-delete" data-action="deleteOb" data-sid="' +
          ob.studentId +
          '" data-obid="' +
          ob.id +
          '" data-stop-prop="true" title="Delete" aria-label="Delete observation">' +
          TRASH_SVG +
          '</button>') +
      '</div>'
    );
  }

  return {
    TRASH_SVG: TRASH_SVG,
    typeBandHtml: typeBandHtml,
    syncTypeBand: syncTypeBand,
    contextMenuHtml: contextMenuHtml,
    focusContextMenu: focusContextMenu,
    contextMenuKey: contextMenuKey,
    html: html,
    context: context,
    typePillHtml: typePillHtml,
    typeBlockHtml: typeBlockHtml,
    dayHeaderHtml: dayHeaderHtml,
    parts: parts,
    cardTime: cardTime,
    cardWhen: cardWhen,
    dateFormat: dateFormat,
    assessmentTitle: assessmentTitle,
    isLinked: isLinked,
    obDay: obDay,
    quotedIndex: quotedIndex,
    quotedLabel: quotedLabel,
    captureKey: captureKey,
    sameCaptureIndex: sameCaptureIndex,
    withLabel: withLabel,
  };
})();

window.ObsCard = ObsCard; // bridge until the classic files that read it import it

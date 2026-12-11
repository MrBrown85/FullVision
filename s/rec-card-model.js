// @ts-check
/* rec-card-model.js — the pure parts of the student's recording cards and feedback
   (docs/plans/audio-submissions-plan.md, slice A4; artboards 18, 20, 22 to 25, 32, 33).
   No page, no data module: state in, words and numbers out, so tests can read them.

   - stateOf: which card a recording gets on Assignments.
   - split / momentOf: a teacher's level-click mark is not a comment; it is that
     criterion's play-from-here moment.
   - activeAt: the comment under the playhead.
   - whenWords / dayWords: dates in the class's zone, as the cards say them. */
export const RecCardModel = (function () {
  'use strict';

  /** @param {number} n */
  function two(n) {
    return (n < 10 ? '0' : '') + n;
  }

  /** The day (YYYY-MM-DD) an instant falls on in a zone. @param {string | number | Date} at @param {string} [zone] */
  function dayIn(at, zone) {
    var t = new Date(at);
    if (isNaN(+t)) return '';
    try {
      var o = /** @type {Record<string,string>} */ ({});
      new Intl.DateTimeFormat('en-CA', {
        timeZone: zone || 'America/Vancouver',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
      })
        .formatToParts(t)
        .forEach(function (x) {
          o[x.type] = x.value;
        });
      return o.year + '-' + o.month + '-' + o.day;
    } catch (e) {
      return t.getFullYear() + '-' + two(t.getMonth() + 1) + '-' + two(t.getDate());
    }
  }

  /** "Fri, Dec 5" from a day. @param {string} day */
  function dayWords(day) {
    if (!/^\d{4}-\d{2}-\d{2}/.test(String(day || ''))) return '';
    var t = new Date(String(day).slice(0, 10) + 'T12:00:00Z');
    return t.toLocaleDateString('en-CA', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' });
  }

  /** "Dec 12" from a day. @param {string} day */
  function shortDay(day) {
    if (!/^\d{4}-\d{2}-\d{2}/.test(String(day || ''))) return '';
    var t = new Date(String(day).slice(0, 10) + 'T12:00:00Z');
    return t.toLocaleDateString('en-CA', { month: 'short', day: 'numeric', timeZone: 'UTC' });
  }

  /** "7:40 p.m." in a zone. @param {string | number | Date} at @param {string} [zone] */
  function clock(at, zone) {
    var t = new Date(at);
    if (isNaN(+t)) return '';
    var h = 0;
    var m = '00';
    try {
      new Intl.DateTimeFormat('en-CA', {
        timeZone: zone || 'America/Vancouver',
        hour: 'numeric',
        minute: '2-digit',
        hourCycle: 'h23',
      })
        .formatToParts(t)
        .forEach(function (x) {
          if (x.type === 'hour') h = Number(x.value) % 24;
          if (x.type === 'minute') m = x.value;
        });
    } catch (e) {
      h = t.getHours();
      m = two(t.getMinutes());
    }
    return (h % 12 || 12) + ':' + m + (h < 12 ? ' a.m.' : ' p.m.');
  }

  /** Whole days from one day to another. @param {string} a @param {string} b */
  function daysBetween(a, b) {
    return Math.round((Date.parse(b + 'T12:00:00Z') - Date.parse(a + 'T12:00:00Z')) / 86400000);
  }

  /** "Today, 8:14 p.m.", "Yesterday, 9:02 p.m.", "Wed, 7:40 p.m." in the last week, else "Dec 1, 9:02 p.m.". @param {string} iso @param {string | number | Date} now @param {string} [zone] */
  function whenWords(iso, now, zone) {
    var d = dayIn(iso, zone);
    var today = dayIn(now, zone);
    if (!d || !today) return '';
    var gap = daysBetween(d, today);
    var lead =
      gap === 0 ? 'Today' : gap === 1 ? 'Yesterday' : gap > 1 && gap < 7 ? dayWords(d).split(',')[0] : shortDay(d);
    return lead + ', ' + clock(iso, zone);
  }

  /**
   * Which card a recording gets: 'none' (nothing recorded: the page's own Hand In My Work), 'unfinished' (23),
   * 'partner' (18, a part a partner added since the student looked), 'sent' (20), 'late' (24), 'closed' (25),
   * 'revise' (22), 'returned' (My Learning's Your Feedback has it).
   * @param {{ status: string, window?: string, parts: any[], link?: any }} rec @param {number} [fromPartner] parts new from someone else
   */
  function stateOf(rec, fromPartner) {
    if (!rec) return 'none';
    if (rec.status === 'returned') return 'returned';
    if (rec.status === 'revise') return 'revise';
    if (rec.status === 'sent') return 'sent';
    if (!rec.parts.length && !rec.link) return 'none';
    if (rec.window === 'closed') return 'closed';
    if (rec.window === 'late') return 'late';
    return fromPartner && fromPartner > 0 ? 'partner' : 'unfinished';
  }

  /** A teacher's level-click mark: not a comment. @param {any} c */
  function isMark(c) {
    if (!c) return false;
    var marked = String(c.id || '').indexOf('mk-') === 0 || c.mark === true;
    return marked && !String(c.text || '').trim();
  }

  /** The comments, in time order, and the marks, apart. @param {any[]} list @returns {{ comments: any[], marks: any[] }} */
  function split(list) {
    var all = (list || []).slice().sort(function (a, b) {
      return (a.at || 0) - (b.at || 0);
    });
    return { comments: all.filter(c => !isMark(c)), marks: all.filter(isMark) };
  }

  /** Where ▶ plays from for a criterion: its mark, else its first comment; null when it has neither. @param {string} crit @param {{ comments: any[], marks: any[] }} s */
  function momentOf(crit, s) {
    var at = function (/** @type {any[]} */ l) {
      var one = l.filter(c => c.crit === crit)[0];
      return one ? Number(one.at) || 0 : null;
    };
    var m = at(s.marks);
    return m !== null ? m : at(s.comments);
  }

  /** The comment under the playhead: the last one at or before the time; null before the first. @param {any[]} comments in time order @param {number} ms @returns {any} */
  function activeAt(comments, ms) {
    var found = null;
    for (var i = 0; i < comments.length; i++) {
      if (comments[i].at <= ms) found = comments[i];
      else break;
    }
    return found;
  }

  /** The comments that fall inside one part. @param {any[]} comments @param {any[]} parts @param {string} id */
  function onPart(comments, parts, id) {
    var M = /** @type {any} */ (window).RecordingModel;
    var from = M.offsetOf(parts, id);
    var part = parts.filter(p => p.id === id)[0];
    if (!part) return [];
    var to = from + M.partMs(part);
    var last = parts[parts.length - 1] === part;
    return comments.filter(c => c.at >= from && (c.at < to || (last && c.at <= to)));
  }

  /** "2 Comments", "1 Comment", "No Comments". @param {number} n */
  function countWords(n) {
    return n === 0 ? 'No Comments' : n + (n === 1 ? ' Comment' : ' Comments');
  }

  /** A part recorded since the piece was returned. @param {{ at?: string }} part @param {string | null | undefined} returnedAt */
  function redone(part, returnedAt) {
    return !!(returnedAt && part && part.at && part.at > returnedAt);
  }

  /** A colour mixed toward white, for the bars still to play. @param {string} hex #rrggbb */
  function lighten(hex) {
    var n = parseInt(String(hex).slice(1), 16);
    if (isNaN(n)) return '#b9d3f0';
    var mix = function (/** @type {number} */ c) {
      return Math.round(c + (255 - c) * 0.7);
    };
    var out = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map(mix);
    return '#' + out.map(c => ('0' + c.toString(16)).slice(-2)).join('');
  }

  return {
    lighten: lighten,
    dayIn: dayIn,
    dayWords: dayWords,
    shortDay: shortDay,
    clock: clock,
    whenWords: whenWords,
    stateOf: stateOf,
    isMark: isMark,
    split: split,
    momentOf: momentOf,
    activeAt: activeAt,
    onPart: onPart,
    countWords: countWords,
    redone: redone,
  };
})();

window.RecCardModel = RecCardModel; // bridge until the classic files that read it import it

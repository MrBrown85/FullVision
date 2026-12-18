// @ts-check
/* assign-audio-model.js — the plain arithmetic behind recordings on the Assignments page and in the
   Inbox (slice A6, docs/plans/audio-submissions-plan.md). No page, no storage, no sound: it takes
   plain objects (a Recording from RecordingData, a submission) and returns words and lists.
   AssignAudio (assign-audio.js) draws them; AssignAudioPlay (assign-audio-play.js) plays them. */
export const AssignAudioModel = (function () {
  'use strict';

  /** "24 Min" for a listening time; '' for none.*/
  function minutesText(min: unknown) {
    var n = Math.round(Number(min) || 0);
    return n > 0 ? n + ' Min' : '';
  }

  /** The Grade Submissions button's words: "Grade Submissions · 24 Min".*/
  function gradeWords(min: unknown) {
    var t = minutesText(min);
    return 'Grade Submissions' + (t ? ' · ' + t : '');
  }

  /** "3:02 / 8:57", or "3:02 / 8:57 (3:57 over)" past the piece's Maximum Length (shared/recording-over.js).
   */
  function timeText(at: number, total: number, limit: number | null) {
    var W = window;
    return (
      W.RecordingModel.fmt(at) +
      ' / ' +
      (W.RecordingOver ? W.RecordingOver.words(total, limit || null) : W.RecordingModel.fmt(total))
    );
  }

  /** What else came in beside a recording: photos, a PDF, links, writing.*/
  function alsoSentCount(sub: FvWorkSubmission | null | undefined) {
    if (!sub) return 0;
    var n = (sub.files || []).length + (sub.links || []).length;
    if (sub.writing && sub.writing.chars > 0) n += 1;
    return n;
  }

  /** The first word of a member's name.*/
  function firstName(member: RecMember) {
    return String((member && member.name) || '')
      .trim()
      .split(/\s+/)[0];
  }

  /** One chip per part, "Opening · Priya", coloured by the person who speaks it.
      @param rec a Recording*/
  function partChips(
    rec: Recording,
  ): { id: string; text: string; who: string; text_colour: string; solid: string; soft: string }[] {
    var M = window.RecordingModel;
    var members = (rec && rec.members) || [];
    return ((rec && rec.parts) || []).map(function (p, i: number) {
      var who = (p.speakers && p.speakers[0]) || p.by;
      var member = members.filter(function (m) {
        return m.id === who;
      })[0];
      var c = M.colour(members, who, null);
      var name = firstName(member);
      return {
        id: p.id,
        text: M.label(p, i + 1) + (name ? ' · ' + name : ''),
        who: who,
        text_colour: c.text,
        solid: c.solid,
        soft: c.soft,
      };
    });
  }

  /** Whose a recording is: "Priya Kaur", "Priya Kaur and Jordan Kim", "Priya Kaur and 2 more".
   */
  function whose(rec: Recording) {
    var names = ((rec && rec.members) || []).map(function (m) {
      return String(m.name || '').trim();
    });
    if (names.length < 2) return names[0] || 'Recording';
    return names.length === 2 ? names[0] + ' and ' + names[1] : names[0] + ' and ' + (names.length - 1) + ' more';
  }

  /**
   * The loudest peak in the part's file between two times, 0-100.
   **/
  function loudest(part: RecPart, f0: number, f1: number) {
    var peaks = (part && part.peaks) || [];
    if (!peaks.length) return 8;
    var ms = part.ms || 1;
    var lo = Math.max(0, Math.min(peaks.length - 1, Math.floor((f0 / ms) * peaks.length)));
    var hi = Math.max(lo, Math.min(peaks.length - 1, Math.ceil((f1 / ms) * peaks.length) - 1));
    var top = 0;
    for (var k = lo; k <= hi; k++) top = Math.max(top, Number(peaks[k]) || 0);
    return top;
  }

  /** n bars over the whole recording: each its height (0-100) and who speaks it.
   */
  function barsOf(rec: Recording, n: number): { h: number; who: string }[] {
    var RM = window.RecordingModel;
    var segs = RM.segments(rec.parts);
    var total = RM.total(rec.parts);
    var out = [];
    for (var i = 0; i < n && segs.length; i++) {
      var t0 = (i / n) * total;
      var t1 = ((i + 1) / n) * total;
      var seg =
        segs.filter(function (s) {
          return t0 < s.offset + (s.to - s.from);
        })[0] || segs[segs.length - 1];
      var p = seg.part;
      var f0 = seg.from + (t0 - seg.offset);
      var f1 = seg.from + (t1 - seg.offset);
      out.push({ h: loudest(p, f0, f1), who: (p.speakers && p.speakers[0]) || p.by });
    }
    return out;
  }

  /** Where each part after the first begins, as a fraction of the whole.*/
  function boundaries(rec: Recording) {
    var RM = window.RecordingModel;
    var total = RM.total(rec.parts) || 1;
    return rec.parts.slice(1).map(function (p) {
      return RM.offsetOf(rec.parts, p.id) / total;
    });
  }

  /**
   * A solid colour mixed toward white, for the bars still to play.
   * @param hex #rrggbb
   * @param [keep] share of the colour kept
   */
  function tint(hex: string, keep?: number) {
    var k = keep == null ? 0.28 : keep;
    var n = parseInt(String(hex).replace('#', ''), 16);
    var mix = function (c: number) {
      return Math.round(c * k + 255 * (1 - k));
    };
    var h = function (c: number) {
      return ('0' + mix(c).toString(16)).slice(-2);
    };
    return '#' + h((n >> 16) & 255) + h((n >> 8) & 255) + h(n & 255);
  }

  /**
   * The part that plays at `ms` into the whole recording, as an index.
   **/
  function partIndexAt(rec: Recording, ms: number) {
    var M = window.RecordingModel;
    var at = M.locate(rec.parts, ms);
    return at && typeof at.index === 'number' ? at.index : 0;
  }

  /**
   * Whom Listen to All plays next: the position after `i` in `list`, or -1 at the end.
   **/
  function nextIndex(i: number, n: number) {
    return i + 1 < n ? i + 1 : -1;
  }

  /** The recordings still to grade, in the page's order.
      @param order student ids in the order the page lists them
      @param recOf a student's Recording or null
      @param waiting whether the student's work still waits
      @returns a pair or group's recording is listed once */
  function queue(
    order: string[],
    recOf: (sid: string) => Recording | null,
    waiting: (sid: string) => boolean,
  ): { sid: string; rec: Recording }[] {
    var seen = {} as Record<string, boolean>;
    var out: { sid: string; rec: Recording }[] = [];
    order.forEach(function (sid) {
      var rec = recOf(sid);
      if (!rec || !rec.parts || !rec.parts.length || !waiting(sid)) return;
      var key = rec.parts[0].id;
      if (seen[key]) return;
      seen[key] = true;
      out.push({ sid: sid, rec: rec });
    });
    return out;
  }

  return {
    minutesText: minutesText,
    gradeWords: gradeWords,
    timeText: timeText,
    alsoSentCount: alsoSentCount,
    partChips: partChips,
    whose: whose,
    barsOf: barsOf,
    boundaries: boundaries,
    tint: tint,
    partIndexAt: partIndexAt,
    nextIndex: nextIndex,
    queue: queue,
  };
})();

window.AssignAudioModel = AssignAudioModel; // bridge until the classic files that read it import it

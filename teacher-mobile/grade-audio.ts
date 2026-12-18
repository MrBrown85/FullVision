// @ts-check
/* grade-audio.js — a student's recording on the phone's grading card (docs/plans/audio-submissions-plan.md, slice
   A8; artboard 61). Behind the build flag recordings.

   teacher-mobile/grade-photos.js puts this place on the card (html, one line); this file fills it when it appears
   on the page, so no screen has to call it again: the parts as chips (who, how long, the one playing marked), the
   wave with its pins and the playhead, the time and the total, speed, back 10 s, play, forward 10 s, and "Comment
   at 5:06"; each criterion on the card gets its marked moments (grade-audio-moments.js). Presses are the card's
   own `data-mga`. The sound and the lock screen's controls are grade-audio-player.js's; the sheet that takes the
   words is grade-audio-comment.js. Comments save through RecordingData.saveComments. Playback stops when the card
   goes (a swipe to another student, a tab or the grader left) and never when the screen locks. */
import { BuildFlags } from '../shared/build-flags.ts';
import { esc } from '../shared/html.ts';

/** The card's recording as the phone grades it: the words, the file, the comments and the criteria names. */
export interface GaSession {
  cid: string;
  aid: string;
  sid: string;
  key: string;
  rec: Recording;
  total: number;
  comments: RecComment[];
  names: Record<string, string>;
  student: string;
  piece: string;
}

/** The place on a card (.m-ra) with what the grader keeps on it. */
export type GaBox = HTMLElement & { _ra?: GaSession; _part?: number };

export const MGradeAudio = (function () {
  'use strict';

  var M = window.MGradeAudioModel;
  var P = window.MGradeAudioPlayer;
  var X = window.MGradeAudioMoments;

  var I = {
    play: '<svg width="24" height="24" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 5v14l11-7z"/></svg>',
    pause:
      '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" aria-hidden="true"><path d="M9 5v14"/><path d="M15 5v14"/></svg>',
    back: '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 12a9 9 0 1 0 3-6.7"/><path d="M3 4v5h5"/></svg>',
    fwd: '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12a9 9 0 1 1-3-6.7"/><path d="M21 4v5h-5"/></svg>',
    bubble:
      '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>',
  };

  function on() {
    return typeof BuildFlags !== 'undefined' && BuildFlags.on('recordings');
  }

  /**
   * The recording to grade: sent, with at least one part.
   **/
  function recOf(cid: string, aid: string, sid: string) {
    var rec = window.RecordingData && RecordingData.of(cid, aid, sid);
    if (!rec || !rec.parts || !rec.parts.length) return null;
    return rec.status === 'none' || rec.status === 'draft' ? null : rec;
  }

  /**
   * The place on the card, before the photos; '' when the flag is off or nothing was recorded.
   **/
  function html(cid: string, a: FvAssessment, st: FvStudent) {
    if (!on() || !a || !st || !recOf(cid, a.id, st.id)) return '';
    return (
      '<div class="m-ra" data-cid="' +
      esc(cid) +
      '" data-aid="' +
      esc(String(a.id)) +
      '" data-sid="' +
      esc(String(st.id)) +
      '" data-key="' +
      esc(P.keyOf(cid, a.id, st.id)) +
      '"><p class="m-ra-wait" role="status">Opening the recording…</p></div>'
    );
  }

  /**
   * A line about the work sent, "Recording · 8:57", with any photos or writing after it; `text` as it was when there is no recording.
   *@param n photos
   **/
  function words(sub: FvWorkSubmission | null | undefined, n: number, text: string) {
    var cid = typeof getActiveCourse === 'function' ? getActiveCourse() : '';
    var rec = on() && sub && cid ? recOf(cid, String(sub.assessment_id), String(sub.enrollment_id)) : null;
    if (!rec) return text;
    var head = 'Recording · ' + window.RecordingOver.length(cid, String(sub!.assessment_id), rec);
    return n > 0 || (sub && sub.writing) ? head + ' · ' + text : head;
  }

  function sessionOf(box: GaBox | null) {
    return box && box._ra ? box._ra : null;
  }

  function colourVars(v: { solid: string; soft: string; text: string } | null) {
    var c = v && /^#[0-9a-f]{3,8}$/i.test(v.solid) ? v : { solid: '#0066cc', soft: '#e8f1ff', text: '#0058d0' };
    return '--ra-solid:' + c.solid + ';--ra-soft:' + c.soft + ';--ra-text:' + c.text;
  }

  // html-safe: names, times and ids go through esc; colours are checked hex from the model's palette
  function partsHtml(s: NonNullable<ReturnType<typeof describe>>, playing: number) {
    return M.partRows(s.rec, playing)
      .map(function (r) {
        var colour = window.RecordingModel.colour(s.rec.members || [], r.by, '');
        return (
          '<button type="button" class="m-ra-part' +
          (r.playing ? ' is-playing' : '') +
          '" data-mga="part" data-i="' +
          r.index +
          '" style="' +
          colourVars(colour) +
          '"><span class="m-ra-part-title">' +
          esc(r.title) +
          '</span><span class="m-ra-part-line">' +
          esc(r.line) +
          '</span></button>'
        );
      })
      .join('');
  }

  // html-safe: described above; the wave and its pins are MGradeAudioWave's
  function cardHtml(s: NonNullable<ReturnType<typeof describe>>) {
    var total = window.RecordingOver.words(s.total, window.RecordingOver.limit(s.cid, s.aid, s.rec));
    return (
      '<div class="m-ra-parts" role="group" aria-label="Parts">' +
      partsHtml(s, -1) +
      '</div><div class="m-ra-wave" data-mga="wave">' +
      '</div><div class="m-ra-times"><span class="m-ra-now">0:00</span><span>' +
      esc(total) +
      '</span></div><div class="m-ra-controls">' +
      '<button type="button" class="m-ra-btn m-ra-speed" data-mga="speed" aria-label="Playback speed 1×">1×</button>' +
      '<button type="button" class="m-ra-btn" data-mga="back" aria-label="Back 10 seconds">' +
      I.back +
      '</button><button type="button" class="m-ra-btn m-ra-play" data-mga="play" aria-label="Play">' +
      I.play +
      '</button><button type="button" class="m-ra-btn" data-mga="fwd" aria-label="Forward 10 seconds">' +
      I.fwd +
      '</button><span class="m-ra-gap" aria-hidden="true"></span></div>' +
      '<button type="button" class="m-ra-comment" data-mga="comment">' +
      I.bubble +
      '<span class="m-ra-comment-text">Comment at 0:00</span></button>'
    );
  }

  /** The words the player and the sheet use for this card.*/
  function describe(box: GaBox) {
    var cid = box.getAttribute('data-cid')!;
    var aid = box.getAttribute('data-aid')!;
    var sid = box.getAttribute('data-sid')!;
    var rec = recOf(cid, aid, sid);
    if (!rec) return null;
    var st = (getStudents(cid) || []).find(function (x: FvStudent) {
      return x.id === sid;
    });
    var a = (getAssessments(cid) || []).find(function (x: FvAssessment) {
      return x.id === aid;
    });
    return {
      cid: cid,
      aid: aid,
      sid: sid,
      key: P.keyOf(cid, aid, sid),
      rec: rec,
      total: window.RecordingModel.total(rec.parts),
      comments: RecordingData.comments(cid, aid, sid) || [],
      names: {} as Record<string, string>,
      student: st ? displayName(st) : '',
      piece: a ? a.title : '',
    };
  }

  /**
   * The criteria's names, for a pin's label.
   **/
  function nameCriteria(box: GaBox, s: GaSession) {
    s.names = {};
    X.criteriaOn(box).forEach(function (c) {
      s.names[c.id] = c.name;
    });
  }

  /** The part playing is scrolled into view in the row of chips, moving only that row (never the cards).*/
  function showRinged(row: HTMLElement) {
    var on = row.querySelector<HTMLElement>('.is-playing');
    if (!on) return;
    var edge = 16;
    if (on.offsetLeft < row.scrollLeft + edge) row.scrollLeft = on.offsetLeft - edge;
    else if (on.offsetLeft + on.offsetWidth > row.scrollLeft + row.clientWidth - edge)
      row.scrollLeft = on.offsetLeft + on.offsetWidth - row.clientWidth + edge;
  }

  /** The play button, the time, the speed, the part ringed: what the player says now.*/
  function paint(box: GaBox) {
    var s = sessionOf(box);
    if (!s) return;
    var st = P.stateOf(s.key);
    var now = window.RecordingModel.fmt(st.time);
    var q = function (sel: string) {
      return box.querySelector<HTMLElement>(sel)!;
    };
    q('.m-ra-now').textContent = now;
    q('.m-ra-comment-text').textContent = 'Comment at ' + now;
    var play = q('.m-ra-play');
    play.setAttribute('aria-label', st.playing ? 'Pause' : 'Play');
    play.innerHTML = st.playing ? I.pause : I.play; // html-safe: fixed icons
    var sp = q('.m-ra-speed');
    sp.textContent = M.speedText(st.rate);
    sp.setAttribute('aria-label', 'Playback speed ' + M.speedText(st.rate));
    // The chips are drawn again only when the part playing changes, so a press is never lost to a redraw.
    var ringed = st.open ? st.part : -1;
    if (box._part !== ringed) {
      box._part = ringed;
      var row = q('.m-ra-parts');
      row.innerHTML = partsHtml(s, ringed); // html-safe: partsHtml
      showRinged(row);
    }
    window.MGradeAudioWave.head(box, s, st.time);
  }

  /** One place filled.*/
  function fill(box: GaBox) {
    box.setAttribute('data-drawn', '1');
    var s = describe(box);
    if (!s) return;
    box._ra = s;
    nameCriteria(box, s);
    box.innerHTML = cardHtml(s); // html-safe: cardHtml
    window.MGradeAudioWave.mount(box, s);
    X.paintChips(box, s.comments);
    paint(box);
  }

  /** Every place on the page not yet filled.*/
  function fillAll(root: Document) {
    if (!on() || !root || !root.querySelectorAll) return;
    root.querySelectorAll<GaBox>('.m-ra:not([data-drawn])').forEach(fill);
  }

  /* ── Presses ───────────────────────────────────────────────────── */

  /**
   * Open the recording for this card, then do `then`.
   **/
  function withOpen(box: GaBox, then: () => void) {
    var s = sessionOf(box);
    if (!s) return;
    P.open(s.cid, s.aid, s.sid, s.rec, { student: s.student, piece: s.piece }).then(
      function () {
        stopIfAway(); // the card may have gone while the files opened
        if (P.openKey()) then();
      },
      function () {
        /* a recording that would not open stays still: the play button stays Play */
      },
    );
  }

  function toggle(box: GaBox) {
    var s = sessionOf(box);
    var st = P.stateOf(s!.key);
    if (st.open && st.playing) return P.pause();
    withOpen(box, P.play);
  }

  function seekTo(box: GaBox, ms: number) {
    withOpen(box, function () {
      P.seek(ms);
    });
  }

  function press(box: GaBox, el: HTMLElement) {
    var s = sessionOf(box);
    var w = el.getAttribute('data-mga');
    if (w === 'play') return toggle(box);
    if (w === 'speed') return withOpen(box, P.cycleSpeed);
    if (w === 'back')
      return withOpen(box, function () {
        P.skip(-M.SKIP_MS);
      });
    if (w === 'fwd')
      return withOpen(box, function () {
        P.skip(M.SKIP_MS);
      });
    if (w === 'part') {
      var part = s!.rec.parts[Number(el.getAttribute('data-i'))];
      return part ? seekTo(box, window.RecordingModel.offsetOf(s!.rec.parts, part.id)) : undefined;
    }
    if (w === 'comment') return openComment(box);
    if (w === 'moment') return openComment(box, el.getAttribute('data-id')!);
  }

  function onClick(e: MouseEvent) {
    var t = e.target as HTMLElement | null;
    var pin = t && t.closest && t.closest<HTMLElement>('.aw-pin');
    var el = pin || (t && t.closest && t.closest<HTMLElement>('[data-mga]'));
    if (!el || el.closest('.m-ra-sheet')) return;
    // A criterion's moment sits in the card's marks, not in the recording's own box.
    var box = (el.closest<GaBox>('.m-ra') ||
      (el.closest('.m-swiper-card') || document).querySelector<GaBox>('.m-ra[data-drawn]'))!;
    var s = box && sessionOf(box);
    if (!s) return;
    if (pin) return openComment(box, pin.getAttribute('data-pin-id')!);
    if (el.getAttribute('data-mga') === 'wave') return seekTo(box, window.MGradeAudioWave.msAt(box, s, e.clientX));
    press(box, el);
  }

  /**
   * The sheet on one comment, or (no id) a new one at the playhead.
   *
   */
  function openComment(box: GaBox, id?: string) {
    var s = sessionOf(box);
    window.MGradeAudioComment.openSheet(box, P.stateOf(s!.key).time, id!);
  }

  /* ── Stopping with the card ────────────────────────────────────── */

  /** The recording playing has no card on screen: gone, or swiped past. */
  function stopIfAway() {
    var key = P.openKey();
    if (!key) return;
    var box = document.querySelector('.m-ra[data-key="' + key.replace(/"/g, '') + '"]');
    var card = box && box.closest('.m-swiper-card');
    var swiper = card && card.parentElement;
    var away =
      !box ||
      !card ||
      !swiper ||
      Math.abs((card as HTMLElement).offsetLeft - swiper.scrollLeft) > swiper.clientWidth / 2;
    if (away) P.stop();
  }

  /**
   * Play the window [from, to] of this card's recording once.
   **/
  function hear(box: GaBox, w: { from: number; to: number }) {
    withOpen(box, function () {
      P.hear(w);
    });
  }

  /**
   *@param list the comments as they now stand
   */
  function saved(box: GaBox, list: RecComment[]) {
    var s = sessionOf(box);
    if (!s) return;
    s.comments = list;
    window.MGradeAudioWave.pins(box, s);
    X.paintChips(box, list);
    var ask = RecordingData.saveComments(s.cid, s.aid, s.sid, list);
    // RecordingData holds a live save that fails and tries it again; a failure shows only on the sync dot.
    if (ask && ask.catch) ask.catch(function () {});
  }

  if (typeof document !== 'undefined') {
    document.addEventListener('click', onClick);
    document.addEventListener('scroll', stopIfAway, { capture: true, passive: true });
    P.onChange(function () {
      document.querySelectorAll<GaBox>('.m-ra[data-drawn]').forEach(paint);
    });
    if (typeof MutationObserver !== 'undefined') {
      new MutationObserver(function () {
        fillAll(document);
        stopIfAway();
      }).observe(document.documentElement, { childList: true, subtree: true });
    }
  }

  return {
    html: html,
    words: words,
    fillAll: fillAll,
    sessionOf: sessionOf,
    criteriaOn: X.criteriaOn,
    saved: saved,
    pause: P.pause,
    hear: hear,
  };
})();

window.MGradeAudio = MGradeAudio; // bridge until the classic files that read it import it

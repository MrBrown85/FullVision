// @ts-check
/* rec-feedback-play.js — Listen to Your Work (artboard 33): the screen, its player and its presses
   (docs/plans/audio-submissions-plan.md, slice A4). Behind the build flag `recordings`.

   Opened from Your Feedback (s/rec-feedback.js): the whole recording plays as one timeline
   (shared/audio-player.js). A press on a comment, or on its pin on the waveform, plays from its moment and
   marks it Playing; as playback passes a comment it lights. Everything that moves while it plays, the
   playhead, the time, the lit comment, is changed in place, never by drawing the screen again. A teacher's
   level-click mark is not shown here as a comment (RecCardModel.split); it is that criterion's ▶ moment.
   Back goes to Your Feedback, which is still open under it. */
export const RecHear = (function () {
  'use strict';
  /** @type {any} */ var S = null;
  var RATES = [1, 1.5, 2];

  const on = window.RecUi.on;

  /** @param {any} H */
  function dom(H) {
    var root = H.root || document.body;
    return { root: root, wave: root.querySelector('[data-rcl-wave]') };
  }

  /** Changes what moves with the playhead, in place. @param {any} H @param {number} ms */
  function tick(H, ms) {
    var d = dom(H);
    var total = H.total || 1;
    var playing = !!(H.player && H.player.playing());
    if (d.wave) window.AudioWave.paint(d.wave, { played: ms / total });
    var t = d.root.querySelector('[data-rcl-time]');
    if (t) t.textContent = window.RecordingModel.fmt(ms) + ' / ' + window.RecordingModel.fmt(total);
    var play = d.root.querySelector('[data-rcl-play]');
    if (play) {
      play.classList.toggle('is-playing', playing);
      play.setAttribute('aria-label', playing ? 'Pause' : 'Play');
    }
    var now = window.RecCardModel.activeAt(H.comments, ms);
    d.root.querySelectorAll('.sp-rcl-comment').forEach(function (/** @type {Element} */ el) {
      var lit = !!now && el.getAttribute('data-id') === now.id;
      el.classList.toggle('is-on', lit);
      if (lit) el.setAttribute('aria-current', 'true');
      else el.removeAttribute('aria-current');
      var word = el.querySelector('[data-rcl-now]');
      if (word) word.textContent = lit && playing ? 'Playing' : '';
    });
  }

  /** The player, made the first time it is needed. @param {any} H */
  function player(H) {
    if (H.player) return H.player;
    var M = window.RecordingModel;
    var p = window.AudioPlayer.create({
      segments: M.segments(H.rec.parts),
      urlOf: (/** @type {any} */ x) => H.urls[x.id],
    });
    H.total = p.duration() || M.total(H.rec.parts);
    H.offs = [
      p.on('time', (/** @type {number} */ ms) => tick(H, ms)),
      p.on('end', function () {
        p.seek(0);
        tick(H, 0);
      }),
      p.on('error', () => tick(H, p.time())),
    ];
    p.rate(RATES[H.rate]);
    H.player = p;
    return p;
  }

  /** Lets the player go. @param {any} H */
  function release(H) {
    if (!H || !H.player) return;
    (H.offs || []).forEach((/** @type {() => void} */ f) => f());
    try {
      H.player.destroy();
    } catch (e) {
      /* already gone */
    }
    H.player = null;
  }

  /** Plays from a moment. @param {any} H @param {number} ms */
  function playFrom(H, ms) {
    window.RecPlay.stop();
    var p = player(H);
    p.seek(ms);
    Promise.resolve(p.play()).then(null, () => tick(H, ms));
    tick(H, ms);
  }

  /** @param {any} H */
  function toggle(H) {
    window.RecPlay.stop();
    var p = player(H);
    Promise.resolve(p.toggle()).then(null, () => tick(H, p.time()));
    tick(H, p.time());
  }

  /** @param {any} H */
  function speed(H) {
    H.rate = (H.rate + 1) % RATES.length;
    if (H.player) H.player.rate(RATES[H.rate]);
    var b = dom(H).root.querySelector('[data-rcl-speed]');
    if (b) b.textContent = RATES[H.rate] + '×';
  }

  /** The waveform's bars take each person's colour, and its pins sit at the comments. @param {any} H */
  function drawn(H) {
    var d = dom(H);
    if (!d.wave) return;
    var M = window.RecordingModel;
    var total = Math.max(1, M.total(H.rec.parts));
    var at = 0;
    H.wave.spans.forEach(function (/** @type {any} */ s) {
      var c = M.colour(H.rec.members, s.by, H.rec.me).solid;
      d.wave.querySelectorAll('.aw-bars').forEach(function (/** @type {any} */ layer) {
        for (var i = at; i < at + s.n && i < layer.children.length; i++) {
          layer.children[i].style.setProperty('--aw-played-c', c);
          layer.children[i].style.setProperty('--aw-ahead-c', window.RecCardModel.lighten(c));
        }
      });
      at += s.n;
    });
    window.AudioWave.paint(d.wave, {
      pins: H.comments.map((/** @type {any} */ c) => {
        var crit = H.criteria.filter((/** @type {any} */ x) => x.id === c.crit)[0];
        var t = M.fmt(c.at);
        return { id: c.id, at: c.at / total, label: t, name: 'Comment at ' + t + (crit ? ', ' + crit.name : '') };
      }),
    });
    d.wave.onclick = function (/** @type {MouseEvent} */ e) {
      var pin = /** @type {Element} */ (e.target).closest('.aw-pin');
      var pid = pin ? pin.getAttribute('data-pin-id') : '';
      var c = pid ? H.comments.filter((/** @type {any} */ x) => x.id === pid)[0] : null;
      playFrom(H, c ? c.at : window.AudioWave.at(d.wave, e.clientX) * total);
    };
    tick(H, H.player ? H.player.time() : 0);
  }

  /** Opens Listen to Your Work on a returned piece, and plays from `at` when given. @param {string} aid @param {number | null} at */
  function open(aid, at) {
    var rec = window.RecCard.store.recs[aid];
    if (!S || !rec || !on()) return;
    var view = /** @type {StudentPageFull} */ (StudentPage).viewOf
      ? /** @type {StudentPageFull} */ (StudentPage).viewOf(S)
      : null;
    var piece = view && view.work.filter((/** @type {any} */ x) => x.id === aid)[0];
    Promise.all([window.RecData.urls(aid), window.RecData.feedback(aid)]).then(function (/** @type {any[]} */ got) {
      var s = window.RecCardModel.split(got[1].comments);
      window.RecPlay.stop();
      S.rch = {
        aid: aid,
        rec: rec,
        urls: got[0],
        criteria: got[1].criteria || [],
        comments: s.comments,
        marks: s.marks,
        wave: window.RecHearView.peaksOf(rec),
        total: window.RecordingModel.total(rec.parts),
        rate: 0,
        player: null,
        piece: piece,
      };
      S.screen = 'rec-listen';
      StudentPage.paint('#sp-rcl-title');
      if (window.scrollTo) window.scrollTo(0, 0);
      if (at !== null) playFrom(S.rch, at);
    });
  }

  /** Back to Your Feedback, which is still open. */
  function back() {
    release(S && S.rch);
    S.rch = null;
    S.screen = 'assignments';
    StudentPage.paint('.sp-fb-back');
  }

  /** The page's own Reflect on Feedback, through its button on Your Feedback. */
  function reflect() {
    back();
    var b = /** @type {HTMLElement | null} */ (document.querySelector('[data-act="reflect-open"]'));
    if (b) b.click();
  }

  /** Does the page offer Reflect on Feedback on this piece? @param {any} H */
  function canReflect(H) {
    var view = /** @type {StudentPageFull} */ (StudentPage).viewOf
      ? /** @type {StudentPageFull} */ (StudentPage).viewOf(S)
      : null;
    var p = H.piece;
    return !!(view && view.reflectOn && p && p.kind === 'back' && p.result && p.result.text);
  }

  /** @param {any} state */
  function render(state) {
    var H = state.rch;
    if (!H) return '<main class="sp-main"></main>';
    return window.RecHearView.html(H, canReflect(H));
  }

  /** @param {string} act @param {Element} el */
  function click(act, el) {
    var H = S && S.screen === 'rec-listen' && S.rch;
    if (!H || act.indexOf('rcl-') !== 0) return;
    if (act === 'rcl-back') return back();
    if (act === 'rcl-toggle') return toggle(H);
    if (act === 'rcl-speed') return speed(H);
    if (act === 'rcl-reflect') return reflect();
    if (act === 'rcl-comment') return playFrom(H, Number(el.getAttribute('data-at')) || 0);
  }

  StudentPage.addScreens({
    file: 'rec-feedback-play',
    render: { 'rec-listen': render },
    click: click,
    drawn: function (/** @type {Element} */ root, /** @type {any} */ state) {
      if (state.screen === 'rec-listen' && state.rch) {
        state.rch.root = root;
        drawn(state.rch);
      } else if (state.rch) {
        release(state.rch);
        state.rch = null;
      }
    },
    share: function (/** @type {any} */ state) {
      if (S && state !== S) release(S.rch);
      S = state;
    },
  });

  return { open: open };
})();

window.RecHear = RecHear; // bridge until the classic files that read it import it

// @ts-check
/* rec-feedback-play.js — Listen to Recording (artboard 33): the screen, its player and its presses
   (docs/plans/audio-submissions-plan.md, slice A4). Behind the build flag `recordings`.

   Opened from Your Feedback (s/rec-feedback.js): the whole recording plays as one timeline
   (shared/audio-player.js). A press on a comment, or on its pin on the waveform, plays from its moment and
   marks it Playing; as playback passes a comment it lights. Everything that moves while it plays, the
   playhead, the time, the lit comment, is changed in place, never by drawing the screen again. A teacher's
   level-click mark is not shown here as a comment (RecCardModel.split); it is that criterion's ▶ moment.
   Back goes to Your Feedback, which is still open under it. */
/** Listen to Recording: a returned piece's recording with the teacher's comments (S.rch). */
export interface RecHearState {
  aid: string;
  rec: Recording;
  urls: Record<string, string>;
  criteria: RecCriterion[];
  comments: RecComment[];
  marks: RecComment[];
  wave: { peaks: number[]; spans: { n: number; by: string }[] };
  total: number;
  rate: number;
  player: AudioPlayerApi | null;
  piece: SvPiece | null | undefined;
  /** The element the screen is drawn in, and the listeners to take off when it is left. */
  root?: HTMLElement;
  offs?: (() => void)[];
  msg?: string;
}

import type { StudentPageState } from './student.ts';
export const RecHear = (function () {
  'use strict';
  let S: StudentPageState | null = null;
  const RATES = [1, 1.5, 2];

  const on = window.RecUi.on;

  function dom(H: RecHearState) {
    const root = H.root || document.body;
    return { root: root, wave: root.querySelector<HTMLElement>('[data-rcl-wave]') };
  }

  /**
   * Changes what moves with the playhead, in place.
   **/
  function tick(H: RecHearState, ms: number) {
    const d = dom(H);
    const total = H.total || 1;
    const playing = !!(H.player && H.player.playing());
    if (d.wave) window.AudioWave.paint(d.wave, { played: ms / total });
    const t = d.root.querySelector('[data-rcl-time]');
    if (t) t.textContent = window.RecordingModel.fmt(ms) + ' / ' + window.RecordingModel.fmt(total);
    const play = d.root.querySelector('[data-rcl-play]');
    if (play) {
      play.classList.toggle('is-playing', playing);
      play.setAttribute('aria-label', playing ? 'Pause' : 'Play');
    }
    const now = window.RecCardModel.activeAt(H.comments, ms);
    d.root.querySelectorAll('.sp-rcl-comment').forEach(function (el: Element) {
      const lit = !!now && el.getAttribute('data-id') === now.id;
      el.classList.toggle('is-on', lit);
      if (lit) el.setAttribute('aria-current', 'true');
      else el.removeAttribute('aria-current');
      const word = el.querySelector('[data-rcl-now]');
      if (word) word.textContent = lit && playing ? 'Playing' : '';
    });
  }

  /** The player, made the first time it is needed.*/
  function player(H: RecHearState) {
    if (H.player) return H.player;
    const M = window.RecordingModel;
    const p = window.AudioPlayer.create({
      segments: M.segments(H.rec.parts),
      urlOf: (x: RecPart) => H.urls[x.id],
    });
    H.total = p.duration() || M.total(H.rec.parts);
    H.offs = [
      p.on('time', (ms: number) => tick(H, ms)),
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

  /** Lets the player go.*/
  function release(H: RecHearState | null | undefined) {
    if (!H || !H.player) return;
    (H.offs || []).forEach((f: () => void) => f());
    try {
      H.player.destroy();
    } catch (e) {
      /* already gone */
    }
    H.player = null;
  }

  /**
   * Plays from a moment.
   **/
  function playFrom(H: RecHearState, ms: number) {
    window.RecPlay.stop();
    const p = player(H);
    p.seek(ms);
    Promise.resolve(p.play()).then(null, () => tick(H, ms));
    tick(H, ms);
  }

  function toggle(H: RecHearState) {
    window.RecPlay.stop();
    const p = player(H);
    Promise.resolve(p.toggle()).then(null, () => tick(H, p.time()));
    tick(H, p.time());
  }

  function speed(H: RecHearState) {
    H.rate = (H.rate + 1) % RATES.length;
    if (H.player) H.player.rate(RATES[H.rate]);
    const b = dom(H).root.querySelector('[data-rcl-speed]');
    if (b) b.textContent = RATES[H.rate] + '×';
  }

  /** The waveform's bars take each person's colour, and its pins sit at the comments.*/
  function drawn(H: RecHearState) {
    const d = dom(H);
    if (!d.wave) return;
    const M = window.RecordingModel;
    const total = Math.max(1, M.total(H.rec.parts));
    let at = 0;
    H.wave.spans.forEach(function (s) {
      const c = M.colour(H.rec.members, s.by, H.rec.me).solid;
      d.wave!.querySelectorAll<HTMLElement>('.aw-bars').forEach(function (layer) {
        for (let i = at; i < at + s.n && i < layer.children.length; i++) {
          (layer.children[i] as HTMLElement).style.setProperty('--aw-played-c', c);
          (layer.children[i] as HTMLElement).style.setProperty('--aw-ahead-c', window.RecCardModel.lighten(c));
        }
      });
      at += s.n;
    });
    window.AudioWave.paint(d.wave, {
      pins: H.comments.map((c: RecComment) => {
        const crit = H.criteria.filter((x: RecCriterion) => x.id === c.crit)[0];
        const t = M.fmt(c.at);
        return { id: c.id, at: c.at / total, label: t, name: 'Comment at ' + t + (crit ? ', ' + crit.name : '') };
      }),
    });
    d.wave!.onclick = function (e: MouseEvent) {
      const pin = (e.target as Element).closest('.aw-pin');
      const pid = pin ? pin.getAttribute('data-pin-id') : '';
      const c = pid ? H.comments.filter((x: RecComment) => x.id === pid)[0] : null;
      playFrom(H, c ? c.at : window.AudioWave.at(d.wave!, e.clientX) * total);
    };
    tick(H, H.player ? H.player.time() : 0);
  }

  /**
   * Opens Listen to Recording on a returned piece, and plays from `at` when given.
   **/
  function open(aid: string, at: number | null) {
    const rec = window.RecCard.store.recs[aid];
    if (!S || !rec || !on()) return;
    const view = (StudentPage as StudentPageFull).viewOf ? (StudentPage as StudentPageFull).viewOf(S) : null;
    const piece = view && view.work.filter(x => x.id === aid)[0];
    Promise.all([window.RecData.urls(aid), window.RecData.feedback(aid)]).then(function (got) {
      const s = window.RecCardModel.split(got[1].comments);
      window.RecPlay.stop();
      S!.rch = {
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
      S!.screen = 'rec-listen';
      StudentPage.paint('#sp-rcl-title');
      if (window.scrollTo) window.scrollTo(0, 0);
      if (at !== null) playFrom(S!.rch, at);
    });
  }

  /** Back to Your Feedback, which is still open. */
  function back() {
    release(S && S.rch);
    S!.rch = null;
    S!.screen = 'assignments';
    StudentPage.paint('.sp-fb-back');
  }

  /** The page's own Reflect on Feedback, through its button on Your Feedback. */
  function reflect() {
    back();
    const b = document.querySelector('[data-act="reflect-open"]') as HTMLElement | null;
    if (b) b.click();
  }

  /** Does the page offer Reflect on Feedback on this piece?*/
  function canReflect(H: RecHearState) {
    const view = (StudentPage as StudentPageFull).viewOf ? (StudentPage as StudentPageFull).viewOf(S!) : null;
    const p = H.piece;
    return !!(view && view.reflectOn && p && p.kind === 'back' && p.result && p.result.text);
  }

  function render(state: StudentPageState) {
    const H = state.rch;
    if (!H) return '<main class="sp-main"></main>';
    return window.RecHearView.html(H, canReflect(H));
  }

  function click(act: string, el: Element) {
    const H = S && S.screen === 'rec-listen' && S.rch;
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
    drawn: function (root: HTMLElement, state: StudentPageState) {
      if (state.screen === 'rec-listen' && state.rch) {
        state.rch.root = root;
        drawn(state.rch);
      } else if (state.rch) {
        release(state.rch);
        state.rch = null;
      }
    },
    share: function (state) {
      if (S && state !== S) release(S.rch);
      S = state;
    },
  });

  return { open: open };
})();

window.RecHear = RecHear; // bridge until the classic files that read it import it

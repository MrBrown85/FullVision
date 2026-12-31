// @ts-check
import type { RecScreen } from './rec.ts';
import type { RecEditState } from './rec-edit.ts';
/* rec-edit-play.ts — playing on Edit a Part: the part's kept ranges only, so
   what is heard is what Done will keep (shared/audio-player.ts plays the
   ranges as one timeline). The playhead is a place in the file; the player
   counts only the kept time, so the two are turned into each other with
   RecEditMath.toFile and toKept. An edit stops playing and the next press of
   Play builds the player again from the edited ranges. */
export const RecEditPlay = (function () {
  'use strict';
  let E0: RecEditState | null = null; // the edit that has a player
  let player: AudioPlayerApi | null = null;
  let offs: (() => void)[] = [];

  function stop(E: RecEditState | undefined | null) {
    if (!E) return;
    E.playing = false;
    if (!player || E0 !== E) return;
    offs.forEach(f => f());
    offs = [];
    try {
      player.destroy();
    } catch (err) {
      /* already gone */
    }
    player = null;
    E0 = null;
  }

  function stopAll() {
    if (E0) stop(E0);
  }

  /**
   * The player for this edit's kept ranges.
   **/
  function build(R: RecScreen, E: RecEditState, sync: () => void, tick: () => void) {
    const part = { id: E.id, ms: E.part.ms, keep: E.keep } as RecPart;
    const p = window.AudioPlayer.create({
      segments: window.RecordingModel.segments([part]),
      urlOf: () => R.urls[E.id],
    });
    const Mth = window.RecEditMath;
    offs = [
      p.on('time', function (ms: number) {
        if (E0 !== E) return;
        E.at = Mth.toFile(E.keep, ms);
        tick();
      }),
      p.on('end', function () {
        if (E0 !== E) return;
        E.playing = false;
        E.at = Mth.span(E.keep)[0];
        p.seek(0);
        sync();
      }),
      p.on('error', function () {
        if (E0 !== E) return;
        E.playing = false;
        E.msg = 'This part could not be played here.';
        sync();
      }),
    ];
    player = p;
    E0 = E;
  }

  /**
   * Play or pause. `sync` puts everything where the state is, `tick` only the playhead.
   **/
  function toggle(R: RecScreen, E: RecEditState, sync: () => void, tick: () => void) {
    if (E.playing && player && E0 === E) {
      player.pause();
      E.playing = false;
      return sync();
    }
    stop(E);
    build(R, E, sync, tick);
    const sp = window.RecEditMath.span(E.keep);
    if (E.at >= sp[1] - 100) E.at = sp[0];
    player!.seek(window.RecEditMath.toKept(E.keep, E.at));
    E.playing = true;
    sync();
    Promise.resolve(player!.play()).then(null, function () {
      E.playing = false;
      sync();
    });
  }

  /** The playhead was moved by hand: a player that has been built follows.*/
  function seek(E: RecEditState) {
    if (player && E0 === E) player.seek(window.RecEditMath.toKept(E.keep, E.at));
  }

  return { toggle: toggle, stop: stop, stopAll: stopAll, seek: seek };
})();

window.RecEditPlay = RecEditPlay; // bridge until the classic files that read it import it

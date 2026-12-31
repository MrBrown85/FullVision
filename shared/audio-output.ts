// @ts-check
/* What AudioPlayer (shared/audio-player.ts) needs from the device, kept apart
   so the player's own file stays small: a playable address for a part, the
   Boost graph, and the lock-screen controls.

   Checked Nov 30 2026 (MDN, WebKit's bug tracker), not from memory:
   - preservesPitch is on by default and Baseline since December 2023; older
     Safari has only webkitPreservesPitch, so both are set.
   - Older Safari plays Opus in WebM unevenly from an <audio> element (WebKit
     bugs 183852, 238546, 245428). When canPlayType says '' for a part's type,
     the part is decoded and played as a WAV object URL: an Opus file by the
     app's own decoder (AudioSqueeze.toWav, libopus in a worker), anything
     else, or Opus that decoder cannot read, by decodeAudioData;
     when that fails too, the player reports an 'error' with code 'decode'.
     The page's connect-src has no blob:, so a part given as an object URL
     cannot be fetched back for decoding: urlOf may resolve to the Blob
     itself, and the player makes (and later revokes) its own address. The
     data modules that make an object URL for a part (RecordingData.openPart,
     RecData) say which Blob it stands for with remember(url, blob), and
     forget(url) when they let it go, so a screen that hands the player the
     address still gets the fallback.
   - createMediaElementSource takes an element once and for good, so the
     Boost graph is made on the first boost(true) and kept; with Boost off
     the graph passes the sound straight through. */
export const AudioOutput = (function () {
  const kept: Map<string, Blob> = new Map();

  /**
   * Says which file an object URL stands for; gives back the URL.
   **/
  function remember(url: string, blob: Blob) {
    if (typeof url === 'string' && blob && typeof blob === 'object') kept.set(url, blob);
    return url;
  }

  function forget(url: string) {
    kept.delete(url);
  }

  /** Can this device play `mime` from an <audio> element? An unknown type is tried as it is.*/
  function canPlay(mime: string | undefined) {
    if (!mime) return true;
    try {
      return document.createElement('audio').canPlayType(mime) !== '';
    } catch (e) {
      return true;
    }
  }

  /**
   * The file behind `src`: the Blob itself, or fetched from its address.
   **/
  function bytesOf(src: string | Blob): Promise<Blob> {
    if (typeof src !== 'string') return Promise.resolve(src);
    const known = kept.get(src);
    if (known) return Promise.resolve(known);
    return fetch(src).then(function (r) {
      if (!r.ok) throw new Error('load');
      return r.blob();
    });
  }

  /**
   * A playable address for a part's file. `src` is what urlOf gave: an
   * address, or the file itself (better: the page's policy lets fetch read
   * no blob: address, so only a Blob can be decoded when the device cannot
   * play its type). Then the file is decoded and played as a WAV object URL.
   * Every object URL made here is passed to `made`, so the player revokes it.
   **/
  function playable(src: string | Blob, mime: string | undefined, made: (u: string) => void): Promise<string> {
    const file = typeof src === 'string' ? kept.get(src) : src;
    const type = mime || (file && file.type) || undefined;
    if (canPlay(type)) {
      if (typeof src === 'string') return Promise.resolve(src);
      const url = URL.createObjectURL(src);
      made(url);
      return Promise.resolve(url);
    }
    return bytesOf(src)
      .then(function (blob) {
        const whole = () => window.AudioPeaks.decode(blob).then(window.AudioPeaks.wav);
        // Opus goes through the app's own decoder first (shared/audio-squeeze.ts, slice A12), then decodeAudioData.
        const Q = window.AudioSqueeze;
        if (!Q || !Q.canUnpack(type)) return whole();
        // Too long for this device, or anything on a phone: never a second, whole-file decode.
        return Q.toWav(blob).catch(e => ((e && e.code === 'long') || Q.small() ? Promise.reject(e) : whole()));
      })
      .then(function (wavBlob) {
        const wavUrl = URL.createObjectURL(wavBlob);
        made(wavUrl);
        return wavUrl;
      });
  }

  /**
   * Keeps pitch at every speed.
   **/
  function setRate(el: HTMLMediaElement, rate: number) {
    const any = el as HTMLMediaElement & {
      preservesPitch: boolean;
      webkitPreservesPitch: boolean;
      mozPreservesPitch: boolean;
    };
    any.preservesPitch = true;
    any.webkitPreservesPitch = true;
    any.mozPreservesPitch = true;
    el.playbackRate = rate;
    el.defaultPlaybackRate = rate;
  }

  /** The Boost graph: each element → (compressor → make-up gain, or straight) → speakers. */
  class Boost {
    declare ctx: AudioContext | null;
    declare comp: DynamicsCompressorNode | null;
    declare on: boolean;
    declare sources: { el: HTMLMediaElement; src: MediaElementAudioSourceNode }[];
    constructor() {
      /** @type {AudioContext | null} */
      this.ctx = null;
      /** @type {DynamicsCompressorNode | null} */
      this.comp = null;
      this.on = false;
      /** @type {{ el: HTMLMediaElement, src: MediaElementAudioSourceNode }[]} */
      this.sources = [];
    }

    /** Makes the graph the first time; false when the device has no Web Audio. */
    _graph() {
      if (this.ctx) return true;
      const w = window as Window & { AudioContext?: typeof AudioContext; webkitAudioContext?: typeof AudioContext };
      const Ctx = w.AudioContext || w.webkitAudioContext;
      if (!Ctx) return false;
      const ctx = new Ctx() as AudioContext;
      const comp = ctx.createDynamicsCompressor();
      // Quiet speakers come up and loud ones come down: a firm compressor,
      // then gain to bring the level back up.
      comp.threshold.value = -36;
      comp.knee.value = 24;
      comp.ratio.value = 6;
      comp.attack.value = 0.005;
      comp.release.value = 0.25;
      const gain = ctx.createGain();
      gain.gain.value = 2.2;
      comp.connect(gain);
      gain.connect(ctx.destination);
      this.ctx = ctx;
      this.comp = comp;
      return true;
    }

    _route(src: MediaElementAudioSourceNode) {
      if (!this.ctx || !this.comp) return;
      src.disconnect();
      src.connect(this.on ? this.comp : this.ctx.destination);
    }

    /** Takes an element into the graph, once there is one.*/
    adopt(el: HTMLMediaElement) {
      if (!this.ctx || this.sources.some(s => s.el === el)) return;
      try {
        const src = this.ctx.createMediaElementSource(el);
        this.sources.push({ el: el, src: src });
        this._route(src);
      } catch (e) {
        /* already taken: it keeps playing as it was */
      }
    }

    /**
     *@returns whether Boost is working
     */
    set(value: boolean, els: HTMLMediaElement[]): boolean {
      this.on = !!value;
      if (this.on && !this._graph()) return false;
      const ctx = this.ctx;
      if (!ctx) return false;
      if (ctx.state === 'suspended') ctx.resume().catch(() => {});
      els.forEach(el => this.adopt(el));
      this.sources.forEach(s => this._route(s.src));
      return this.on;
    }

    close() {
      if (this.ctx) this.ctx.close().catch(() => {});
      this.ctx = null;
      this.sources = [];
    }
  }

  function makeBoost() {
    return new Boost();
  }

  /**
   * The lock screen's actions for `player`.
   **/
  function actionsFor(player: {
    play: () => Promise<void> | void;
    pause: () => void;
    seek: (ms: number) => void;
    time: () => number;
  }): Record<string, (d?: MediaSessionActionDetails) => void> {
    return {
      play: () => void player.play(),
      pause: () => player.pause(),
      seekbackward: () => player.seek(player.time() - 10000),
      seekforward: () => player.seek(player.time() + 10000),
      seekto: d => {
        if (d && isFinite(d.seekTime!)) player.seek(d.seekTime! * 1000);
      },
    };
  }

  function setActions(ms: MediaSession, actions: Record<string, MediaSessionActionHandler>, clear: boolean) {
    Object.keys(actions).forEach(name => {
      try {
        ms.setActionHandler(name as MediaSessionAction, clear ? null : actions[name]);
      } catch (e) {
        /* an action this device does not offer */
      }
    });
  }

  /**
   * The lock screen's play, pause and ±10 s for `player`; returns a function that takes them away.
   **/
  function lockScreen(
    player: { play: () => void | Promise<void>; pause: () => void; seek: (ms: number) => void; time: () => number },
    info: { title: string; artist?: string },
  ) {
    const ms = navigator.mediaSession;
    if (!ms) return () => {};
    const w = window;
    try {
      if (w.MediaMetadata) ms.metadata = new w.MediaMetadata({ title: info.title || '', artist: info.artist || '' });
    } catch (e) {
      /* no metadata on this device */
    }
    const actions = actionsFor(player);
    setActions(ms, actions, false);
    return () => setActions(ms, actions, true);
  }

  /**
   * Tells the lock screen where playback is.
   **/
  function position(t: number, total: number, rate: number) {
    const ms = navigator.mediaSession;
    if (!ms || typeof ms.setPositionState !== 'function' || !(total > 0)) return;
    try {
      ms.setPositionState({ duration: total / 1000, position: Math.min(total, t) / 1000, playbackRate: rate });
    } catch (e) {
      /* ignore */
    }
  }

  return {
    canPlay: canPlay,
    playable: playable,
    setRate: setRate,
    makeBoost: makeBoost,
    lockScreen: lockScreen,
    position: position,
    remember: remember,
    forget: forget,
    /** The file an object URL stands for, if it was remembered.*/
    blobOf: (url: string) => kept.get(url) || null,
  };
})();

window.AudioOutput = AudioOutput; // bridge until the classic files that read it import it

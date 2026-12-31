// @ts-check
/* Plays a recording's kept ranges, across several files, as one timeline
   (docs/plans/audio-submissions-plan.md, "The audio engine"). No data access:
   the screen passes the segments (RecordingModel.segments) and urlOf(part),
   which resolves to an address the page may play (an object URL; the
   Content-Security-Policy allows media from 'self' and blob: only) or to
   the file itself as a Blob. Give the Blob when there is one: a device that
   cannot play the part's type gets it decoded to a WAV, and the page may
   not fetch a blob: address back to decode it.

   const p = AudioPlayer.create({ segments, urlOf });
   p.on('time', ms => …); p.play(); p.seek(90000); p.rate(1.5);

   Timeline maths are in shared/audio-timeline.js; the device's side (a WAV
   when the device cannot play a type, Boost, the lock screen) is in
   shared/audio-output.js, which says what was checked about Safari.

   The time event fires on every animation frame while playing (four times a
   second while the page is hidden), from a clock that runs at the playback
   rate: it goes back only on a seek, a loop, a preview's return or a play
   from the start. While the sound loads or lags it holds; when the sound is
   ahead it runs a quarter faster (AudioTimeline.pace). Every public method
   is bound, so `button.onclick = p.toggle` works. */
/** What AudioOutput.makeBoost() returns (shared/audio-output.ts). */
type Boost = {
  adopt: (el: HTMLMediaElement) => void;
  set: (value: boolean, els: HTMLMediaElement[]) => boolean;
  close: () => void;
};
export type Segment = { part: RecPart; from: number; to: number; offset: number };

export const AudioPlayer = (function () {
  const DRIFT = 150;
  const END_SLACK = 30; // ms before a range's end that counts as its end
  const RATES = [1, 1.5, 2];
  const PUBLIC =
    'play pause toggle seek time duration playing rate skipSilence boost loop preview on mediaSession destroy';

  class Player {
    declare T: {
      CATCH: number;
      pace: (clock: number, sound: number, drift: number, was: number) => number;
      KEEP: number;
      partId: (part: Segment['part']) => string;
      total: (segments: Segment[]) => number;
      clamp: (ms: number, lo: number, hi: number) => number;
      locate: (segments: Segment[], ms: number) => { index: number; file: number } | null;
      toTimeline: (segments: Segment[], index: number, fileMs: number) => number;
      silencesIn: (silences: number[][], from: number, to: number) => number[][];
      skipTarget: (silences: number[][], fileMs: number) => number | null;
      segmentSilences: (segments: Segment[], byPart: Record<string, number[][]>) => number[][][];
      range: (a: number, b: number, end: number) => number[] | null;
    };
    declare O: {
      canPlay: (mime: string | undefined) => boolean;
      playable: (src: string | Blob, mime: string | undefined, made: (u: string) => void) => Promise<string>;
      setRate: (el: HTMLMediaElement, rate: number) => void;
      makeBoost: () => Boost;
      lockScreen: (
        player: { play: () => void | Promise<void>; pause: () => void; seek: (ms: number) => void; time: () => number },
        info: { title: string; artist?: string },
      ) => () => void;
      position: (t: number, total: number, rate: number) => void;
      remember: (url: string, blob: Blob) => string;
      forget: (url: string) => void;
      blobOf: (url: string) => Blob | null;
    };
    declare segs: Segment[];
    declare urlOf: (part: Segment['part']) => Promise<string | Blob> | string | Blob;
    declare total: number;
    declare handlers: { [x: string]: Function[] };
    declare media: { [x: string]: { el: HTMLAudioElement; ready: Promise<HTMLAudioElement> } };
    declare made: string[];
    declare boostGraph: Boost;
    declare cur: number;
    declare pos: number;
    declare wall: number;
    declare pacing: number;
    declare isPlaying: boolean;
    declare speed: number;
    declare silences: number[][][];
    declare skip: boolean;
    declare loopRange: number[] | null;
    declare previewing: { end: number; back: number; resume: boolean } | null;
    declare frame: number | null;
    declare slow: number | null;
    declare gen: number;
    declare dead: boolean;
    declare sessionOff: (() => void) | null;
    declare lastPos: number;
    declare onEnded: () => void;
    constructor(opts: {
      segments: Segment[];
      urlOf: (part: Segment['part']) => Promise<string | Blob> | string | Blob;
    }) {
      this.T = window.AudioTimeline;
      this.O = window.AudioOutput;
      /** @type {Segment[]} */
      this.segs = (opts.segments || []).slice();
      this.urlOf = opts.urlOf;
      this.total = this.T.total(this.segs);
      /** @type {Record<string, Function[]>} */
      this.handlers = { time: [], part: [], end: [], error: [] };
      /** @type {Record<string, { el: HTMLAudioElement, ready: Promise<HTMLAudioElement> }>} */
      this.media = {};
      /** @type {string[]} */
      this.made = [];
      this.boostGraph = this.O.makeBoost();
      this.cur = 0;
      this.pos = 0; // timeline ms when paused; the clock's anchor while playing
      this.wall = 0; // performance.now() at the anchor
      this.pacing = 1; // the clock's pace as a share of the rate (AudioTimeline.pace)
      this.isPlaying = false;
      this.speed = 1;
      /** @type {number[][][]} */
      this.silences = this.segs.map(() => []);
      this.skip = false;
      /** @type {number[] | null} */
      this.loopRange = null;
      /** @type {{ end:number, back:number, resume:boolean } | null} */
      this.previewing = null;
      /** @type {number | null} */
      this.frame = null;
      /** @type {number | null} */
      this.slow = null;
      this.gen = 0; // bumps on every cue, so a late load does not play an old spot
      this.dead = false;
      /** @type {null | (() => void)} */
      this.sessionOff = null;
      this.lastPos = -Infinity;
      this.onEnded = () => {
        if (this.isPlaying && this._current()?.ended) this._next(); // the last part's own word, late, skips none
      };
      const self = this as any; // any: binds each public method by its name in PUBLIC; a typed record needs a cast through unknown, which the brief bans
      PUBLIC.split(' ').forEach(name => {
        self[name] = self[name].bind(this);
      });
    }

    _emit(name: string, ...args: unknown[]) {
      (this.handlers[name] || []).forEach(fn => {
        try {
          fn(...args);
        } catch (e) {
          const S = window.Sentry;
          if (S && S.captureException) S.captureException(e);
        }
      });
    }

    _fail(code: string, cause: { words?: string; code?: string } | null | undefined) {
      let words = code === 'decode' ? 'This device cannot play this recording.' : 'The recording could not be loaded.';
      if (cause && cause.words) words = cause.words; // a part too long for this device (AudioSqueeze.toWav)
      const err = new Error(words) as Error & { code?: string; cause?: { words?: string; code?: string } | null };
      err.code = code;
      err.cause = cause;
      this.isPlaying = false;
      this._stopClock();
      this._emit('error', err);
    }

    /** The element for segment i's part, loading it the first time.*/
    _load(i: number) {
      const seg = this.segs[i];
      const id = this.T.partId(seg.part);
      if (this.media[id]) return this.media[id].ready;
      const el = document.createElement('audio') as HTMLAudioElement;
      el.preload = 'auto';
      this.O.setRate(el, this.speed);
      this.boostGraph.adopt(el);
      const mime = seg.part && typeof seg.part === 'object' ? seg.part.mime : undefined;
      const ready = Promise.resolve(this.urlOf(seg.part))
        .then(url => this.O.playable(url, mime, u => this.made.push(u)))
        .then(url => this._open(el, url));
      this.media[id] = { el: el, ready: ready };
      ready.catch(e => {
        delete this.media[id];
        if (!this.dead) this._fail(e && e.code === 'decode' ? 'decode' : 'load', e);
      });
      return ready;
    }

    _open(el: HTMLAudioElement, url: string): Promise<HTMLAudioElement> {
      return new Promise((resolve, reject) => {
        el.addEventListener('loadedmetadata', () => resolve(el), { once: true });
        el.addEventListener('error', () => reject(new Error('load')), { once: true });
        el.addEventListener('ended', this.onEnded);
        el.src = url;
        el.load();
      });
    }

    /** The element playing now, if it is loaded. */
    _current() {
      const seg = this.segs[this.cur];
      const m = seg && this.media[this.T.partId(seg.part)];
      return m ? m.el : null;
    }

    _anchor(t: number) {
      this.pos = t;
      this.wall = performance.now();
      this.pacing = 1;
    }

    /** Runs the clock on from where it is now, at pace p.*/
    _steer(p: number) {
      if (p === this.pacing) return;
      this._anchor(this.time());
      this.pacing = p;
    }

    _stopClock() {
      if (this.frame !== null) cancelAnimationFrame(this.frame);
      if (this.slow !== null) clearInterval(this.slow);
      this.frame = this.slow = null;
    }

    _startClock() {
      this._stopClock();
      const step = () => {
        this.frame = null;
        if (!this.isPlaying) return;
        this._tick();
        if (this.isPlaying && document.visibilityState === 'visible') this.frame = requestAnimationFrame(step);
      };
      this.frame = requestAnimationFrame(step);
      // Animation frames stop while the page is hidden (a locked phone): a
      // slow timer keeps parts moving on and the lock screen up to date.
      this.slow = window.setInterval(() => {
        if (document.visibilityState !== 'visible') this._tick();
        else if (this.frame === null && this.isPlaying) this.frame = requestAnimationFrame(step);
      }, 250);
    }

    /**
     * Puts segment i's element at file time f, playing it if the player plays.
     **/
    _cue(i: number, f: number) {
      const gen = ++this.gen;
      const prev = this._current();
      if (i !== this.cur) {
        if (prev) prev.pause();
        this.cur = i;
        this._emit('part', i, this.segs[i]);
      }
      return this._load(i).then(
        el => {
          if (gen !== this.gen || this.dead) return;
          if (Math.abs(el.currentTime * 1000 - f) > 20) el.currentTime = f / 1000;
          this.O.setRate(el, this.speed);
          if (this.isPlaying) this._start(el);
          if (this.segs[i + 1]) this._load(i + 1).catch(() => {});
        },
        () => {},
      );
    }

    _start(el: HTMLAudioElement) {
      const p = el.play();
      if (p && p.catch)
        p.catch(e => {
          // The browser wants a tap first: stop the clock with it.
          if (e && e.name === 'NotAllowedError') this.pause();
        });
    }

    _next() {
      const n = this.cur + 1;
      if (n < this.segs.length) {
        // A clock a little ahead of the boundary holds there for the next file.
        this._anchor(Math.max(this.segs[n].offset, this.time()));
        this._cue(n, this.segs[n].from);
        return;
      }
      this.isPlaying = false;
      this._stopClock();
      const el = this._current();
      if (el) el.pause();
      this._anchor(this.total);
      this.previewing = null;
      this._emit('time', this.total);
      this._emit('end');
    }

    /** One step of the clock: ends of ranges, silences, loops, the time event. */
    _tick() {
      const el = this._current();
      const seg = this.segs[this.cur];
      if (!el || !seg || el.readyState < 1) {
        this._steer(0); // no sound yet: the playhead waits for it
        return this._emit('time', this.time());
      }
      const f = el.currentTime * 1000;
      if (f >= seg.to - END_SLACK) return this._next();
      const actual = this.T.toTimeline(this.segs, this.cur, f);
      this._steer(el.paused || el.seeking ? 0 : this.T.pace(this.time(), actual, DRIFT, this.pacing));
      const jump = this.skip ? this.T.skipTarget(this.silences[this.cur], f) : null;
      if (jump !== null) {
        el.currentTime = jump / 1000;
        this._anchor(this.T.toTimeline(this.segs, this.cur, jump));
      }
      const t = this.time();
      if (this.previewing && t >= this.previewing.end) return this._endPreview();
      if (this.loopRange && t >= this.loopRange[1]) return this.seek(this.loopRange[0]);
      this._emit('time', t);
      if (Math.abs(t - this.lastPos) >= 1000) {
        this.lastPos = t;
        this.O.position(t, this.total, this.speed);
      }
    }

    _endPreview() {
      const pv = this.previewing;
      this.previewing = null;
      if (!pv) return;
      if (!pv.resume) this.pause();
      this.seek(pv.back);
    }

    /** Timeline ms now, on the steady clock. */
    time() {
      if (!this.isPlaying) return this.pos;
      return Math.min(this.total, this.pos + (performance.now() - this.wall) * this.speed * this.pacing);
    }

    duration() {
      return this.total;
    }

    playing() {
      return this.isPlaying;
    }

    play() {
      if (this.dead || !this.segs.length) return Promise.resolve();
      if (this.pos >= this.total - END_SLACK) this._anchor(0);
      this.isPlaying = true;
      this._anchor(this.pos);
      this._startClock();
      const at = this.T.locate(this.segs, this.pos);
      return at ? this._cue(at.index, at.file) : Promise.resolve();
    }

    pause() {
      if (!this.isPlaying) return;
      const t = this.time();
      this.isPlaying = false;
      this._stopClock();
      const el = this._current();
      if (el) el.pause();
      this._anchor(t);
      this._emit('time', t);
    }

    toggle() {
      if (!this.isPlaying) return this.play();
      this.pause();
      return Promise.resolve();
    }

    seek(ms: number) {
      const at = this.T.locate(this.segs, ms);
      if (!at) return;
      this._anchor(this.T.toTimeline(this.segs, at.index, at.file));
      this._cue(at.index, at.file);
      this._emit('time', this.pos);
    }

    /** 1, 1.5 or 2, with the pitch kept.*/
    rate(r: number) {
      const t = this.time();
      this.speed = RATES.indexOf(r) >= 0 ? r : 1;
      this._anchor(t);
      Object.keys(this.media).forEach(id => this.O.setRate(this.media[id].el, this.speed));
      return this.speed;
    }

    /**
     *@param [byPart] each part's silences, in its file's ms
     */
    skipSilence(on: boolean, byPart: Record<string, number[][]>) {
      this.skip = !!on;
      if (byPart) this.silences = this.T.segmentSilences(this.segs, byPart);
    }

    /** Compressor and make-up gain through Web Audio.*/
    boost(on: boolean) {
      const els = Object.keys(this.media).map(id => this.media[id].el);
      return this.boostGraph.set(on, els);
    }

    /**
     * loop(a, b) repeats a range of the timeline; loop(null) stops.
     *
     */
    loop(a: number | null, b: number) {
      this.loopRange = a === null || b === undefined ? null : this.T.range(a, b, this.total);
      return this.loopRange;
    }

    /**
     * Plays a to b, then goes back to where it was (playing or not).
     **/
    preview(a: number, b: number) {
      const r = this.T.range(a, b, this.total);
      if (!r) return;
      const back = this.previewing ? this.previewing.back : this.time();
      const resume = this.previewing ? this.previewing.resume : this.isPlaying;
      this.seek(r[0]);
      this.previewing = { end: r[1], back: back, resume: resume };
      if (!this.isPlaying) this.play();
    }

    /**
     *@returns unsubscribe
     */
    on(name: 'time' | 'part' | 'end' | 'error', fn: Function): () => void {
      if (this.handlers[name]) this.handlers[name].push(fn);
      return () => {
        this.handlers[name] = (this.handlers[name] || []).filter(f => f !== fn);
      };
    }

    /** Lock-screen play, pause and ±10 s.*/
    mediaSession(info: { title: string; artist?: string }) {
      if (this.sessionOff) this.sessionOff();
      this.sessionOff = this.O.lockScreen(this, info);
    }

    destroy() {
      this.dead = true;
      this.isPlaying = false;
      this._stopClock();
      Object.keys(this.media).forEach(id => {
        const el = this.media[id].el;
        el.pause();
        el.removeEventListener('ended', this.onEnded);
        el.removeAttribute('src');
        el.load();
      });
      this.media = {};
      this.made.forEach(u => URL.revokeObjectURL(u));
      this.made = [];
      this.boostGraph.close();
      if (this.sessionOff) this.sessionOff();
      this.sessionOff = null;
      this.handlers = { time: [], part: [], end: [], error: [] };
    }
  }

  function create(opts: {
    segments: Segment[];
    urlOf: (part: Segment['part']) => Promise<string | Blob> | string | Blob;
  }) {
    return new Player(opts);
  }

  const O = () => window.AudioOutput; // remember/forget: which file an object URL stands for
  return {
    create: create,
    RATES: RATES,
    remember: (u: string, b: Blob) => O().remember(u, b),
    forget: (u: string) => O().forget(u),
  };
})();

window.AudioPlayer = AudioPlayer; // bridge until the classic files that read it import it

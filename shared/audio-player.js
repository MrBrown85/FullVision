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
export const AudioPlayer = (function () {
  var DRIFT = 150;
  var END_SLACK = 30; // ms before a range's end that counts as its end
  var RATES = [1, 1.5, 2];
  var PUBLIC =
    'play pause toggle seek time duration playing rate skipSilence boost loop preview on mediaSession destroy';

  /** @typedef {{ part:any, from:number, to:number, offset:number }} Segment */

  class Player {
    /** @param {{ segments: Segment[], urlOf: (part: any) => Promise<string | Blob> | string | Blob }} opts */
    constructor(opts) {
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
        if (this.isPlaying) this._next();
      };
      var self = /** @type {any} */ (this);
      PUBLIC.split(' ').forEach(name => {
        self[name] = self[name].bind(this);
      });
    }

    /** @param {string} name @param {...any} args */
    _emit(name, ...args) {
      (this.handlers[name] || []).forEach(fn => {
        try {
          fn(...args);
        } catch (e) {
          var S = /** @type {any} */ (window).Sentry;
          if (S && S.captureException) S.captureException(e);
        }
      });
    }

    /** @param {string} code @param {any} [cause] */
    _fail(code, cause) {
      var words = code === 'decode' ? 'This device cannot play this recording.' : 'The recording could not be loaded.';
      if (cause && cause.words) words = cause.words; // a part too long for this device (AudioSqueeze.toWav)
      var err = /** @type {Error & { code?: string, cause?: any }} */ (new Error(words));
      err.code = code;
      err.cause = cause;
      this.isPlaying = false;
      this._stopClock();
      this._emit('error', err);
    }

    /** The element for segment i's part, loading it the first time. @param {number} i */
    _load(i) {
      var seg = this.segs[i];
      var id = this.T.partId(seg.part);
      if (this.media[id]) return this.media[id].ready;
      var el = /** @type {HTMLAudioElement} */ (document.createElement('audio'));
      el.preload = 'auto';
      this.O.setRate(el, this.speed);
      this.boostGraph.adopt(el);
      var mime = seg.part && typeof seg.part === 'object' ? seg.part.mime : undefined;
      var ready = Promise.resolve(this.urlOf(seg.part))
        .then(url => this.O.playable(url, mime, u => this.made.push(u)))
        .then(url => this._open(el, url));
      this.media[id] = { el: el, ready: ready };
      ready.catch(e => {
        delete this.media[id];
        if (!this.dead) this._fail(e && e.code === 'decode' ? 'decode' : 'load', e);
      });
      return ready;
    }

    /** @param {HTMLAudioElement} el @param {string} url @returns {Promise<HTMLAudioElement>} */
    _open(el, url) {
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
      var seg = this.segs[this.cur];
      var m = seg && this.media[this.T.partId(seg.part)];
      return m ? m.el : null;
    }

    /** @param {number} t */
    _anchor(t) {
      this.pos = t;
      this.wall = performance.now();
      this.pacing = 1;
    }

    /** Runs the clock on from where it is now, at pace p. @param {number} p */
    _steer(p) {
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
      var step = () => {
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

    /** Puts segment i's element at file time f, playing it if the player plays. @param {number} i @param {number} f */
    _cue(i, f) {
      var gen = ++this.gen;
      var prev = this._current();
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

    /** @param {HTMLAudioElement} el */
    _start(el) {
      var p = el.play();
      if (p && p.catch)
        p.catch(e => {
          // The browser wants a tap first: stop the clock with it.
          if (e && e.name === 'NotAllowedError') this.pause();
        });
    }

    _next() {
      var n = this.cur + 1;
      if (n < this.segs.length) {
        // A clock a little ahead of the boundary holds there for the next file.
        this._anchor(Math.max(this.segs[n].offset, this.time()));
        this._cue(n, this.segs[n].from);
        return;
      }
      this.isPlaying = false;
      this._stopClock();
      var el = this._current();
      if (el) el.pause();
      this._anchor(this.total);
      this.previewing = null;
      this._emit('time', this.total);
      this._emit('end');
    }

    /** One step of the clock: ends of ranges, silences, loops, the time event. */
    _tick() {
      var el = this._current();
      var seg = this.segs[this.cur];
      if (!el || !seg || el.readyState < 1) {
        this._steer(0); // no sound yet: the playhead waits for it
        return this._emit('time', this.time());
      }
      var f = el.currentTime * 1000;
      if (f >= seg.to - END_SLACK) return this._next();
      var actual = this.T.toTimeline(this.segs, this.cur, f);
      this._steer(el.paused || el.seeking ? 0 : this.T.pace(this.time(), actual, DRIFT, this.pacing));
      var jump = this.skip ? this.T.skipTarget(this.silences[this.cur], f) : null;
      if (jump !== null) {
        el.currentTime = jump / 1000;
        this._anchor(this.T.toTimeline(this.segs, this.cur, jump));
      }
      var t = this.time();
      if (this.previewing && t >= this.previewing.end) return this._endPreview();
      if (this.loopRange && t >= this.loopRange[1]) return this.seek(this.loopRange[0]);
      this._emit('time', t);
      if (Math.abs(t - this.lastPos) >= 1000) {
        this.lastPos = t;
        this.O.position(t, this.total, this.speed);
      }
    }

    _endPreview() {
      var pv = this.previewing;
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
      var at = this.T.locate(this.segs, this.pos);
      return at ? this._cue(at.index, at.file) : Promise.resolve();
    }

    pause() {
      if (!this.isPlaying) return;
      var t = this.time();
      this.isPlaying = false;
      this._stopClock();
      var el = this._current();
      if (el) el.pause();
      this._anchor(t);
      this._emit('time', t);
    }

    toggle() {
      if (!this.isPlaying) return this.play();
      this.pause();
      return Promise.resolve();
    }

    /** @param {number} ms */
    seek(ms) {
      var at = this.T.locate(this.segs, ms);
      if (!at) return;
      this._anchor(this.T.toTimeline(this.segs, at.index, at.file));
      this._cue(at.index, at.file);
      this._emit('time', this.pos);
    }

    /** 1, 1.5 or 2, with the pitch kept. @param {number} r */
    rate(r) {
      var t = this.time();
      this.speed = RATES.indexOf(r) >= 0 ? r : 1;
      this._anchor(t);
      Object.keys(this.media).forEach(id => this.O.setRate(this.media[id].el, this.speed));
      return this.speed;
    }

    /** @param {boolean} on @param {Record<string, number[][]>} [byPart] each part's silences, in its file's ms */
    skipSilence(on, byPart) {
      this.skip = !!on;
      if (byPart) this.silences = this.T.segmentSilences(this.segs, byPart);
    }

    /** Compressor and make-up gain through Web Audio. @param {boolean} on */
    boost(on) {
      var els = Object.keys(this.media).map(id => this.media[id].el);
      return this.boostGraph.set(on, els);
    }

    /** loop(a, b) repeats a range of the timeline; loop(null) stops. @param {number | null} a @param {number} [b] */
    loop(a, b) {
      this.loopRange = a === null || b === undefined ? null : this.T.range(a, b, this.total);
      return this.loopRange;
    }

    /** Plays a to b, then goes back to where it was (playing or not). @param {number} a @param {number} b */
    preview(a, b) {
      var r = this.T.range(a, b, this.total);
      if (!r) return;
      var back = this.previewing ? this.previewing.back : this.time();
      var resume = this.previewing ? this.previewing.resume : this.isPlaying;
      this.seek(r[0]);
      this.previewing = { end: r[1], back: back, resume: resume };
      if (!this.isPlaying) this.play();
    }

    /** @param {'time'|'part'|'end'|'error'} name @param {Function} fn @returns {() => void} unsubscribe */
    on(name, fn) {
      if (this.handlers[name]) this.handlers[name].push(fn);
      return () => {
        this.handlers[name] = (this.handlers[name] || []).filter(f => f !== fn);
      };
    }

    /** Lock-screen play, pause and ±10 s. @param {{ title:string, artist?:string }} info */
    mediaSession(info) {
      if (this.sessionOff) this.sessionOff();
      this.sessionOff = this.O.lockScreen(this, info);
    }

    destroy() {
      this.dead = true;
      this.isPlaying = false;
      this._stopClock();
      Object.keys(this.media).forEach(id => {
        var el = this.media[id].el;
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

  /** @param {{ segments: Segment[], urlOf: (part: any) => Promise<string | Blob> | string | Blob }} opts */
  function create(opts) {
    return new Player(opts);
  }

  var O = () => window.AudioOutput; // remember/forget: which file an object URL stands for
  return {
    create: create,
    RATES: RATES,
    remember: (/** @type {string} */ u, /** @type {Blob} */ b) => O().remember(u, b),
    forget: (/** @type {string} */ u) => O().forget(u),
  };
})();

window.AudioPlayer = AudioPlayer; // bridge until the classic files that read it import it

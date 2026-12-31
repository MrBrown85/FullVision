// @ts-check
/* One recording in progress, for AudioRecorder.start (shared/audio-recorder.js
   says what it does and why). Split out so each file stays small: this one
   holds the MediaRecorder, the level meter, the wake lock and the reasons a
   recording stops by itself. */
export type RecOpts = {
  key: string;
  onLevel?: (l: number) => void;
  onSilent?: () => void;
  onStopped?: (info: { ms: number; reason: string }) => void;
  onPiece?: (blob: Blob, n: number, ms: number) => void;
  armed?: boolean;
};
export type RecConfig = {
  bits: number;
  pieceMs: number;
  levelMs: number;
  silentMs: number;
  quiet: number;
  levelOf: (f: Uint8Array) => number;
};
export type RecResult = { blob: Blob; mime: string; ms: number };

export const AudioRecSession = (function () {
  class Session {
    declare opts: {
      key: string;
      onLevel?: (l: number) => void;
      onSilent?: () => void;
      onStopped?: (info: { ms: number; reason: string }) => void;
      onPiece?: (blob: Blob, n: number, ms: number) => void;
      armed?: boolean;
    };
    declare mime: string;
    declare cfg: {
      bits: number;
      pieceMs: number;
      levelMs: number;
      silentMs: number;
      quiet: number;
      levelOf: (f: Uint8Array) => number;
    };
    declare ctx: AudioContext | null;
    declare state: 'starting' | 'ready' | 'recording' | 'paused' | 'stopped';
    declare stream: MediaStream | null;
    declare rec: MediaRecorder | null;
    declare chunks: Blob[];
    declare n: number;
    declare kept: number;
    declare since: number;
    declare quietSince: number;
    declare warned: boolean;
    declare lock: { release(): Promise<void> } | null;
    declare timer: number | null;
    declare done: ((v: { blob: Blob; mime: string; ms: number }) => void) | null;
    declare stopping: Promise<{ blob: Blob; mime: string; ms: number }> | null;
    declare saving: Promise<unknown>;
    declare got: boolean;
    declare poke: number | null;
    declare onVisible: () => void;
    constructor(opts: RecOpts, mime: string, cfg: RecConfig) {
      this.opts = opts;
      this.mime = mime;
      this.cfg = cfg;
      // The level meter's context is made now, inside the tap that started
      // the recording: iOS lets audio start only from a tap.
      const w = window as Window & { AudioContext?: typeof AudioContext; webkitAudioContext?: typeof AudioContext };
      const Ctx = w.AudioContext || w.webkitAudioContext;
      /** @type {AudioContext | null} */
      this.ctx = null;
      try {
        this.ctx = Ctx ? new Ctx() : null;
      } catch (e) {
        this.ctx = null;
      }
      /** @type {'starting'|'ready'|'recording'|'paused'|'stopped'} */
      this.state = 'starting';
      /** @type {MediaStream | null} */
      this.stream = null;
      /** @type {MediaRecorder | null} */
      this.rec = null;
      /** @type {Blob[]} */
      this.chunks = [];
      this.n = 0;
      this.kept = 0; // ms recorded up to the last pause or the stop
      this.since = 0; // performance.now() at the last start or resume
      this.quietSince = 0;
      this.warned = false;
      /** @type {any} */
      this.lock = null;
      /** @type {number | null} */
      this.timer = null;
      /** @type {((v: RecResult) => void) | null} */
      this.done = null;
      /** @type {Promise<RecResult> | null} */
      this.stopping = null;
      // Each piece is written to the device, then handed on (onPiece), one after another in order.
      /** @type {Promise<any>} */
      this.saving = Promise.resolve();
      this.got = false; // any piece yet: a device that gives none until Stop is asked for them on a timer
      /** @type {number | null} */
      this.poke = null;
      this.onVisible = () => this._visible();
    }

    /** ms recorded so far, not counting pauses. */
    ms() {
      return Math.round(this.kept + this._running());
    }

    /** ms since the last start or resume, while recording. */
    _running() {
      return this.state === 'recording' ? performance.now() - this.since : 0;
    }

    _takeLock() {
      const wl = navigator.wakeLock;
      if (!wl || this.state === 'stopped' || document.visibilityState !== 'visible') return;
      wl.request('screen').then(
        lock => {
          if (this.state === 'stopped') lock.release().catch(() => {});
          else this.lock = lock;
        },
        () => {},
      );
    }

    _visible() {
      if (document.visibilityState === 'visible') this._takeLock();
      // Leaving the page: save what is recorded so far right away.
      else if (this.rec && this.rec.state === 'recording') this.rec.requestData();
    }

    _piece(e: BlobEvent) {
      if (!e.data || !e.data.size) return;
      const blob = e.data;
      const n = this.n++;
      const ms = this.ms();
      const hand = this.opts.onPiece;
      this.got = true;
      this.chunks.push(blob);
      this.saving = this.saving
        .then(() => window.AudioRecStore.put(this.opts.key, n, blob, this.mime, ms))
        .then(() => hand && hand(blob, n, ms))
        .catch(() => {});
    }

    /** Some Safari versions give no piece until Stop: with none after two pieces' time, they are asked for on a timer. */
    _watch() {
      const every = this.cfg.pieceMs;
      window.setTimeout(() => {
        if (this.got || this.state === 'stopped' || !this.rec) return;
        this.poke = window.setInterval(() => {
          if (this.rec && this.rec.state === 'recording') this.rec.requestData();
        }, every);
      }, every * 2);
    }

    _meter() {
      const ctx = this.ctx;
      if (!ctx || !this.stream) return;
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 1024;
      ctx.createMediaStreamSource(this.stream).connect(analyser);
      const frame = new Uint8Array(analyser.fftSize);
      this.quietSince = performance.now();
      this.timer = window.setInterval(() => {
        // Ready (armed, not recording yet): the level still moves the Get Ready rings and can say it hears nothing.
        if (this.state !== 'recording' && this.state !== 'ready') return;
        analyser.getByteTimeDomainData(frame);
        this._level(this.cfg.levelOf(frame));
      }, this.cfg.levelMs);
    }

    _level(level: number) {
      const now = performance.now();
      if (level >= this.cfg.quiet) {
        this.quietSince = now;
        this.warned = false;
      } else if (!this.warned && now - this.quietSince >= this.cfg.silentMs) {
        this.warned = true;
        if (this.opts.onSilent) this.opts.onSilent();
      }
      if (this.opts.onLevel) this.opts.onLevel(level);
    }

    _cleanUp() {
      if (this.timer !== null) window.clearInterval(this.timer);
      this.timer = null;
      if (this.poke !== null) window.clearInterval(this.poke);
      this.poke = null;
      document.removeEventListener('visibilitychange', this.onVisible);
      if (this.stream)
        this.stream.getTracks().forEach(t => {
          t.onended = t.onmute = null;
          t.stop();
        });
      if (this.lock) this.lock.release().catch(() => {});
      this.lock = null;
      if (this.ctx) this.ctx.close().catch(() => {});
      this.ctx = null;
    }

    /** Stops for a reason, or (reason null) because the screen asked.*/
    finish(reason: string | null) {
      if (this.stopping) return this.stopping;
      this.kept = this.ms();
      this.state = 'stopped';
      this.stopping = new Promise(resolve => {
        this.done = resolve;
      });
      const rec = this.rec;
      if (rec && rec.state !== 'inactive') rec.stop();
      else this._settle();
      if (reason && this.opts.onStopped) this.opts.onStopped({ ms: this.kept, reason: reason });
      return this.stopping;
    }

    /** Done once every piece is on the device and handed on. */
    _settle() {
      this._cleanUp();
      const done = this.done;
      this.done = null;
      this.saving.then(() => {
        if (done) done({ blob: new Blob(this.chunks, { type: this.mime }), mime: this.mime, ms: this.kept });
      });
    }

    begin(stream: MediaStream) {
      this.stream = stream;
      const rec = new MediaRecorder(stream, { mimeType: this.mime, audioBitsPerSecond: this.cfg.bits });
      this.rec = rec;
      rec.ondataavailable = e => this._piece(e);
      // The browser stopped it by itself (an interruption): keep what was saved.
      rec.onstop = () => {
        if (this.state !== 'stopped') this.finish('interrupted');
        this._settle();
      };
      rec.onerror = () => void this.finish('error');
      stream.getAudioTracks().forEach(t => {
        t.onended = () => void this.finish('ended');
        t.onmute = () => void this.finish('muted');
      });
      if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
      this._meter();
      this._takeLock();
      document.addEventListener('visibilitychange', this.onVisible);
      // Armed: the microphone is open and listened to, but nothing is recorded until go() (the Get Ready screen).
      if (this.opts.armed) {
        this.state = 'ready';
        return this.handle();
      }
      this.go();
      return this.handle();
    }

    /** Starts recording on the stream that is already open. Nothing before this call is in the take. */
    go() {
      if (this.state !== 'ready' && this.state !== 'starting') return;
      const rec = this.rec;
      if (!rec) return;
      rec.start(this.cfg.pieceMs);
      this.state = 'recording';
      this.since = performance.now();
      this.quietSince = this.since;
      this.warned = false;
      this._watch();
    }

    /** What AudioRecorder.start resolves with. */
    handle() {
      const self = this;
      return {
        get state() {
          return self.state;
        },
        mime: this.mime,
        /** ms recorded so far, not counting pauses. */
        time: () => this.ms(),
        /** Armed recordings only: start recording now. */
        go: () => this.go(),
        pause: () => this.pause(),
        resume: () => this.resume(),
        stop: (): Promise<RecResult> => this.finish(null),
      };
    }

    pause() {
      if (this.state !== 'recording' || !this.rec) return;
      this.kept = this.ms();
      this.state = 'paused';
      this.rec.pause();
      this.rec.requestData();
    }

    resume() {
      if (this.state !== 'paused' || !this.rec) return;
      this.since = performance.now();
      this.quietSince = this.since;
      this.state = 'recording';
      this.rec.resume();
    }

    /** The microphone never opened: let go of the meter's context. */
    abandon() {
      this.state = 'stopped';
      if (this.ctx) this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }

  function create(opts: RecOpts, mime: string, cfg: RecConfig) {
    return new Session(opts, mime, cfg);
  }

  return { create: create };
})();

window.AudioRecSession = AudioRecSession; // bridge until the classic files that read it import it

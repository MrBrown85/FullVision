// @ts-check
/* The shape of a recording: bars for the waveform, its long silences, and
   how much quiet it starts and ends with (docs/plans/audio-submissions-plan.md,
   "The audio engine"). AudioPeaks.fromBlob decodes the file on the device
   with decodeAudioData; fromBuffer is the pure part, unit tested on a
   synthetic buffer. AudioPeaks.wav turns decoded sound into a WAV file, which
   AudioPlayer plays when the device cannot play the original.

   What the device can decode (checked Nov 30 2026 against WebKit's bug
   tracker and MDN, not from memory):
   - Chrome and Firefox decode WebM/Opus and Ogg/Opus with decodeAudioData.
   - Safari: WebM/Opus in decodeAudioData and <audio> was uneven from Safari
     15 to 17 (WebKit bugs 183852, 226922, 238546, 245428); reports say it is
     consistent from Safari 17.4. A 2026 bug (327697) says decodeAudioData
     still rejects some multi-channel Opus WebM. So a decode can fail on a
     real device: fromBlob rejects with code 'decode' and a plain message,
     and callers show the recording without bars instead of failing.
   - Old Safari has only the callback form of decodeAudioData, and
     webkitAudioContext; decode() handles both. */
export type BufferLike = {
  sampleRate: number;
  length: number;
  numberOfChannels: number;
  getChannelData(c: number): Float32Array;
};

export const AudioPeaks = (function () {
  const SILENCE_MS = 1500; // a silence is a quiet stretch longer than this
  const WINDOW_MS = 50; // loudness is measured over windows this long
  const QUIET = 0.01; // RMS under this (about -40 dBFS) is quiet

  /** The loudest sample of all channels at each index range, as one mono array of absolute values.*/
  function mono(buf: BufferLike) {
    const n = buf.numberOfChannels || 1;
    if (n === 1) return buf.getChannelData(0);
    const out = new Float32Array(buf.length);
    for (let c = 0; c < n; c++) {
      const d = buf.getChannelData(c);
      for (let i = 0; i < d.length; i++) out[i] = Math.max(out[i], Math.abs(d[i]));
    }
    return out;
  }

  /**
   * Bars: the loudest sound in each slice, 0–100, the loudest bar at 100.
   **/
  function barsOf(data: Float32Array, bars: number) {
    const count = Math.max(1, Math.min(bars, data.length || 1));
    const raw = [];
    let top = 0;
    for (let b = 0; b < count; b++) {
      const lo = Math.floor((b * data.length) / count);
      const hi = Math.floor(((b + 1) * data.length) / count);
      let m = 0;
      for (let i = lo; i < hi; i++) {
        const v = Math.abs(data[i]);
        if (v > m) m = v;
      }
      raw.push(m);
      if (m > top) top = m;
    }
    const scale = top > 0 ? 100 / top : 0;
    return raw.map(function (m) {
      return Math.round(m * scale);
    });
  }

  /**
   * Quiet windows, as booleans, one per WINDOW_MS.
   **/
  function quietWindows(data: Float32Array, rate: number) {
    const size = Math.max(1, Math.round((rate * WINDOW_MS) / 1000));
    const out = [];
    for (let lo = 0; lo < data.length; lo += size) {
      const hi = Math.min(data.length, lo + size);
      let sum = 0;
      for (let i = lo; i < hi; i++) sum += data[i] * data[i];
      out.push(Math.sqrt(sum / (hi - lo)) < QUIET);
    }
    return out;
  }

  /**
   * Runs of quiet windows as [startMs, endMs], every length.
   **/
  function quietRuns(quiet: boolean[], ms: number) {
    const runs = [];
    let start = -1;
    for (let w = 0; w <= quiet.length; w++) {
      if (w < quiet.length && quiet[w]) {
        if (start < 0) start = w;
      } else if (start >= 0) {
        runs.push([start * WINDOW_MS, Math.min(ms, w * WINDOW_MS)]);
        start = -1;
      }
    }
    return runs;
  }

  /**
   * The pure part: peaks, silences, lead and tail of decoded sound.
   **/
  function fromBuffer(
    buf: BufferLike,
    bars: number,
  ): { ms: number; peaks: number[]; silences: number[][]; lead: number; tail: number } {
    const data = mono(buf);
    const ms = Math.round((buf.length / buf.sampleRate) * 1000);
    const runs = quietRuns(quietWindows(data, buf.sampleRate), ms);
    const first = runs[0];
    const last = runs[runs.length - 1];
    return {
      ms: ms,
      peaks: barsOf(data, bars || 400),
      silences: runs.filter(function (r) {
        return r[1] - r[0] > SILENCE_MS;
      }),
      lead: first && first[0] === 0 ? first[1] : 0,
      tail: last && last[1] >= ms ? ms - last[0] : 0,
    };
  }

  function decodeError(message: string) {
    const err = new Error(message) as Error & { code?: string };
    err.code = 'decode';
    return err;
  }

  let ctx: AudioContext | null = null;
  /** One context for decoding, made on first use. */
  function context() {
    if (ctx) return ctx;
    const w = window as Window & { AudioContext?: typeof AudioContext; webkitAudioContext?: typeof AudioContext };
    const Ctx = w.AudioContext || w.webkitAudioContext;
    if (!Ctx) throw decodeError('This device cannot read recordings.');
    ctx = new Ctx() as AudioContext;
    return ctx;
  }

  /**
   * Decodes a file to sound. Rejects with code 'decode' when the device
   * cannot read it. Takes the callback and the Promise form, for old Safari.
   **/
  function decode(blob: Blob): Promise<AudioBuffer> {
    return blob.arrayBuffer().then(function (bytes) {
      return new Promise(function (resolve, reject) {
        const fail = function () {
          reject(decodeError('This device cannot read this recording.'));
        };
        let c;
        try {
          c = context();
        } catch (e) {
          reject(e);
          return;
        }
        try {
          const p = c.decodeAudioData(bytes, resolve, fail);
          if (p && typeof p.then === 'function') p.then(resolve, fail);
        } catch (e) {
          fail();
        }
      });
    });
  }

  function fromBlob(blob: Blob, bars: number) {
    return decode(blob).then(function (buf) {
      return fromBuffer(buf, bars);
    });
  }

  function ascii(view: DataView, at: number, text: string) {
    for (let i = 0; i < text.length; i++) view.setUint8(at + i, text.charCodeAt(i));
  }

  /**
   * Decoded sound as a 16-bit PCM WAV file (mono, or stereo when the sound
   * has two channels or more).*/
  function wav(buf: BufferLike): Blob {
    const channels = Math.min(2, buf.numberOfChannels || 1);
    const length = buf.length;
    const bytes = new ArrayBuffer(44 + length * channels * 2);
    const view = new DataView(bytes);
    ascii(view, 0, 'RIFF');
    view.setUint32(4, 36 + length * channels * 2, true);
    ascii(view, 8, 'WAVEfmt ');
    view.setUint32(16, 16, true);
    view.setUint16(20, 1, true);
    view.setUint16(22, channels, true);
    view.setUint32(24, buf.sampleRate, true);
    view.setUint32(28, buf.sampleRate * channels * 2, true);
    view.setUint16(32, channels * 2, true);
    view.setUint16(34, 16, true);
    ascii(view, 36, 'data');
    view.setUint32(40, length * channels * 2, true);
    const data = [];
    for (let c = 0; c < channels; c++) data.push(buf.getChannelData(c));
    let at = 44;
    for (let i = 0; i < length; i++) {
      for (let k = 0; k < channels; k++) {
        const s = Math.max(-1, Math.min(1, data[k][i]));
        view.setInt16(at, s < 0 ? s * 0x8000 : s * 0x7fff, true);
        at += 2;
      }
    }
    return new Blob([bytes], { type: 'audio/wav' });
  }

  return {
    SILENCE_MS: SILENCE_MS,
    fromBlob: fromBlob,
    fromBuffer: fromBuffer,
    decode: decode,
    wav: wav,
  };
})();

window.AudioPeaks = AudioPeaks; // bridge until the classic files that read it import it

/**
 * The audio engine's pure parts (docs/plans/audio-submissions-plan.md, A1):
 * the timeline maths the player plays by, skipping silence, peaks and
 * silences from a synthetic buffer, the WAV a device that cannot play Opus
 * gets, the recorder's type choice and error words, and the waveform's
 * markup. Recording and playback themselves are in e2e/audio-engine.spec.js.
 */
import './setup.js';
import { describe, expect, it } from 'vitest';
import { appSource } from './helpers/app-source.js';
import { runInThisContext } from 'node:vm';
import { parseHTML } from 'linkedom';

['shared/audio-timeline.ts', 'shared/audio-peaks.ts', 'shared/audio-recorder.ts', 'shared/audio-wave.ts'].forEach(f =>
  runInThisContext(appSource(new URL('../' + f, import.meta.url)), { filename: f }),
);

const T = globalThis.AudioTimeline;
// Part a kept 500–3500, then b whole (0–7000): 10 s on the timeline.
const segs = [
  { part: { id: 'a' }, from: 500, to: 3500, offset: 0 },
  { part: { id: 'b' }, from: 0, to: 7000, offset: 3000 },
];

describe('AudioTimeline', () => {
  it('adds up the kept ranges', () => {
    expect(T.total(segs)).toBe(10000);
    expect(T.total([])).toBe(0);
  });

  it('finds the part and the time inside its file', () => {
    expect(T.locate(segs, 0)).toEqual({ index: 0, file: 500 });
    expect(T.locate(segs, 2999)).toEqual({ index: 0, file: 3499 });
    expect(T.locate(segs, 3000)).toEqual({ index: 1, file: 0 });
    expect(T.locate(segs, 4500)).toEqual({ index: 1, file: 1500 });
    // Outside the timeline it holds at the ends.
    expect(T.locate(segs, -50)).toEqual({ index: 0, file: 500 });
    expect(T.locate(segs, 99999)).toEqual({ index: 1, file: 7000 });
    expect(T.locate(segs, NaN)).toEqual({ index: 0, file: 500 });
    expect(T.locate([], 10)).toBeNull();
  });

  it('turns a file time back into timeline time, kept inside the range', () => {
    expect(T.toTimeline(segs, 0, 1500)).toBe(1000);
    expect(T.toTimeline(segs, 1, 2500)).toBe(5500);
    expect(T.toTimeline(segs, 0, 100)).toBe(0);
    expect(T.toTimeline(segs, 0, 9000)).toBe(3000);
  });

  it('round-trips every second of the timeline', () => {
    for (let ms = 0; ms < 10000; ms += 250) {
      const at = T.locate(segs, ms);
      expect(T.toTimeline(segs, at.index, at.file)).toBe(ms);
    }
  });

  it('takes a part id or the part itself', () => {
    expect(T.partId({ id: 7 })).toBe('7');
    expect(T.partId('p1')).toBe('p1');
  });

  it('keeps only the silences inside a kept range, sorted and merged', () => {
    expect(
      T.silencesIn(
        [
          [6000, 9000],
          [100, 900],
          [800, 1500],
          [4000, 4000],
        ],
        500,
        7000,
      ),
    ).toEqual([
      [500, 1500],
      [6000, 7000],
    ]);
    expect(T.silencesIn(null, 0, 10)).toEqual([]);
  });

  it('jumps a silence, keeping a short breath at each end', () => {
    const s = [[2000, 5000]];
    expect(T.skipTarget(s, 1999)).toBeNull();
    expect(T.skipTarget(s, 2000 + T.KEEP - 1)).toBeNull();
    expect(T.skipTarget(s, 2000 + T.KEEP)).toBe(5000 - T.KEEP);
    expect(T.skipTarget(s, 4000)).toBe(5000 - T.KEEP);
    // Already in the last breath: keep playing, never jump backwards.
    expect(T.skipTarget(s, 4800)).toBeNull();
    expect(T.skipTarget([], 3000)).toBeNull();
  });

  it("gives each segment its own part's silences", () => {
    const by = T.segmentSilences(segs, { a: [[0, 1000]], b: [[2000, 5000]] });
    expect(by).toEqual([[[500, 1000]], [[2000, 5000]]]);
    expect(T.segmentSilences(segs, {})).toEqual([[], []]);
  });

  it('puts a loop in order, inside the timeline, and refuses an empty one', () => {
    expect(T.range(2000, 1000, 10000)).toEqual([1000, 2000]);
    expect(T.range(-5, 12000, 10000)).toEqual([0, 10000]);
    expect(T.range(1000, 1020, 10000)).toBeNull();
  });
});

/** A buffer-like object: mono, `rate` samples a second, from [seconds, loud] runs. */
function buffer(runs, rate = 8000) {
  const length = runs.reduce((n, r) => n + r[0] * rate, 0);
  const data = new Float32Array(length);
  let at = 0;
  runs.forEach(([secs, loud]) => {
    for (let i = 0; i < secs * rate; i++, at++) data[at] = loud * Math.sin((2 * Math.PI * 200 * at) / rate);
  });
  return { sampleRate: rate, length, numberOfChannels: 1, getChannelData: () => data };
}

describe('AudioTimeline.pace: the playhead never steps back while playing', () => {
  const D = 150;
  it('runs at the rate while the sound is within the drift', () => {
    expect(T.pace(1000, 1000, D, 1)).toBe(1);
    expect(T.pace(1000, 900, D, 1)).toBe(1);
    expect(T.pace(1000, 1140, D, 1)).toBe(1);
  });
  it('holds while the sound is behind, until the sound reaches it', () => {
    expect(T.pace(1000, 800, D, 1)).toBe(0);
    expect(T.pace(1000, 990, D, 0)).toBe(0);
    expect(T.pace(1000, 1000, D, 0)).toBe(1);
  });
  it('catches up a quarter faster while the sound is ahead, until level', () => {
    expect(T.pace(1000, 1200, D, 1)).toBe(T.CATCH);
    expect(T.CATCH).toBe(1.25);
    expect(T.pace(1000, 1010, D, T.CATCH)).toBe(T.CATCH);
    expect(T.pace(1000, 1000, D, T.CATCH)).toBe(1);
  });
  it('a clock run by it, against a sound that starts late and stutters, only moves on', () => {
    // 16 ms frames; the sound starts 700 ms late (a slow computer loading the
    // file), freezes 300 ms in the middle, then jumps 400 ms ahead.
    let clock = 0;
    let p = 1;
    const shown = [];
    for (let f = 0; f < 400; f++) {
      const now = f * 16;
      let sound = Math.max(0, now - 700);
      if (now > 2500) sound = Math.max(1800, now - 1000);
      if (now > 4000) sound = now - 600;
      p = T.pace(clock, sound, D, p);
      clock += 16 * p;
      shown.push(clock);
    }
    for (let i = 1; i < shown.length; i++) expect(shown[i]).toBeGreaterThanOrEqual(shown[i - 1]);
    expect(Math.abs(shown[shown.length - 1] - (399 * 16 - 600))).toBeLessThanOrEqual(D);
  });
});

describe('AudioPeaks.fromBuffer', () => {
  it('measures length, bars, silences longer than 1.5 s, and the quiet at each end', () => {
    // 1 s quiet, 2 s loud, 2 s quiet, 1 s half as loud, 1 s quiet, 1 s loud, 0.5 s quiet.
    const r = globalThis.AudioPeaks.fromBuffer(
      buffer([
        [1, 0],
        [2, 0.8],
        [2, 0],
        [1, 0.4],
        [1, 0],
        [1, 0.8],
        [0.5, 0],
      ]),
      85,
    );
    expect(r.ms).toBe(8500);
    expect(r.peaks).toHaveLength(85);
    expect(Math.max(...r.peaks)).toBe(100);
    expect(r.peaks[0]).toBe(0);
    expect(r.peaks[20]).toBe(100);
    expect(r.peaks[55]).toBeGreaterThan(45);
    expect(r.peaks[55]).toBeLessThan(55);
    // The 2 s gap is a silence; the 1 s gaps are not.
    expect(r.silences).toEqual([[3000, 5000]]);
    expect(r.lead).toBe(1000);
    expect(r.tail).toBe(500);
  });

  it('gives 400 bars by default and never more bars than samples', () => {
    expect(globalThis.AudioPeaks.fromBuffer(buffer([[3, 0.5]])).peaks).toHaveLength(400);
    const tiny = { sampleRate: 8000, length: 10, numberOfChannels: 1, getChannelData: () => new Float32Array(10) };
    expect(globalThis.AudioPeaks.fromBuffer(tiny).peaks).toHaveLength(10);
  });

  it('counts a whole silent file as one silence, lead and tail', () => {
    const r = globalThis.AudioPeaks.fromBuffer(buffer([[2, 0]]), 10);
    expect(r.peaks).toEqual(new Array(10).fill(0));
    expect(r.silences).toEqual([[0, 2000]]);
    expect(r.lead).toBe(2000);
    expect(r.tail).toBe(2000);
  });

  it('takes the louder channel of a stereo file', () => {
    const left = new Float32Array(8000);
    const right = new Float32Array(8000).map((_, i) => 0.6 * Math.sin(i / 3));
    const r = globalThis.AudioPeaks.fromBuffer(
      { sampleRate: 8000, length: 8000, numberOfChannels: 2, getChannelData: c => (c ? right : left) },
      4,
    );
    expect(r.peaks).toEqual([100, 100, 100, 100]);
    expect(r.silences).toEqual([]);
  });
});

describe('AudioPeaks.wav', () => {
  it('writes a 16-bit PCM WAV with the right header and samples', async () => {
    const data = new Float32Array([0, 0.5, -0.5, 1, -1, 2]);
    const blob = globalThis.AudioPeaks.wav({
      sampleRate: 16000,
      length: 6,
      numberOfChannels: 1,
      getChannelData: () => data,
    });
    expect(blob.type).toBe('audio/wav');
    const v = new DataView(await blob.arrayBuffer());
    const text = (at, n) => String.fromCharCode(...Array.from({ length: n }, (_, i) => v.getUint8(at + i)));
    expect(text(0, 4)).toBe('RIFF');
    expect(text(8, 8)).toBe('WAVEfmt ');
    expect(text(36, 4)).toBe('data');
    expect(v.getUint16(22, true)).toBe(1);
    expect(v.getUint32(24, true)).toBe(16000);
    expect(v.getUint32(40, true)).toBe(12);
    expect(v.byteLength).toBe(56);
    const samples = Array.from({ length: 6 }, (_, i) => v.getInt16(44 + i * 2, true));
    // Loudness past full scale is held at full scale.
    expect(samples).toEqual([0, 16383, -16384, 32767, -32768, 32767]);
  });
});

describe('AudioRecorder', () => {
  const R = globalThis.AudioRecorder;

  it('picks WebM Opus, then Ogg Opus, then MP4', () => {
    expect(R.pickMime(() => true)).toBe('audio/mp4;codecs=mp4a.40.2');
    expect(R.pickMime(t => !t.includes('mp4a'))).toBe('audio/webm;codecs=opus');
    expect(R.pickMime(t => !/mp4a|webm/.test(t))).toBe('audio/ogg;codecs=opus');
    expect(R.pickMime(t => t === 'audio/mp4')).toBe('audio/mp4');
    expect(R.pickMime(() => false)).toBeNull();
    // A browser that throws for a type it does not know.
    expect(
      R.pickMime(t => {
        if (t !== 'audio/mp4') throw new Error('no');
        return true;
      }),
    ).toBe('audio/mp4');
  });

  it('names permission and device errors blocked, none or busy', () => {
    expect(R.errorCode({ name: 'NotAllowedError' })).toBe('blocked');
    expect(R.errorCode({ name: 'SecurityError' })).toBe('blocked');
    expect(R.errorCode({ name: 'NotFoundError' })).toBe('none');
    expect(R.errorCode({ name: 'OverconstrainedError' })).toBe('none');
    expect(R.errorCode({ name: 'NotReadableError' })).toBe('busy');
    expect(R.errorCode({ name: 'AbortError' })).toBe('busy');
    expect(R.errorCode(null)).toBe('busy');
  });

  it('reads the level as the loudest sample, 0 to 1', () => {
    expect(R.levelOf(new Uint8Array([128, 128, 128]))).toBe(0);
    expect(R.levelOf(new Uint8Array([128, 192, 128]))).toBe(0.5);
    expect(R.levelOf(new Uint8Array([0, 128]))).toBe(1);
  });

  it('cannot record without MediaRecorder, and says so', async () => {
    expect(R.support().record).toBe(false);
    await expect(R.start({ key: 'k' })).rejects.toMatchObject({ code: 'none' });
  });
});

describe('AudioWave', () => {
  const { document } = parseHTML('<!doctype html><html><body><div id="box"></div></body></html>');
  const box = document.getElementById('box');

  it('draws each bar twice (ahead and played), with a floor so silence still shows', () => {
    box.innerHTML = globalThis.AudioWave.html([0, 50, 100, 250], { height: 120 });
    const w = box.querySelector('.aw');
    expect(w.getAttribute('style')).toContain('height:120px');
    expect(box.querySelectorAll('.aw-ahead .aw-bar')).toHaveLength(4);
    expect(box.querySelectorAll('.aw-played .aw-bar')).toHaveLength(4);
    const heights = Array.from(box.querySelectorAll('.aw-ahead .aw-bar')).map(b => b.getAttribute('style'));
    expect(heights).toEqual(['height:4%', 'height:50%', 'height:100%', 'height:100%']);
    expect(box.querySelector('.aw-bars').getAttribute('aria-hidden')).toBe('true');
    expect(box.querySelector('.aw-loop').hasAttribute('hidden')).toBe(true);
  });

  it('paints only what it is given; pins are named buttons with escaped words', () => {
    box.innerHTML = globalThis.AudioWave.html([10, 20, 30, 40]);
    globalThis.AudioWave.paint(box, {
      boundaries: [0.5],
      pins: [{ id: 'p"1', at: 0.25, label: '0:12 · <b>Voice</b>', name: 'Comment at 0:12' }],
      trimmed: [[0, 0.3]],
      loop: [0.75, 0.5],
    });
    const pin = box.querySelector('.aw-pin');
    expect(pin.tagName).toBe('BUTTON');
    expect(pin.getAttribute('type')).toBe('button');
    expect(pin.getAttribute('data-pin-id')).toBe('p"1');
    expect(pin.getAttribute('aria-label')).toBe('Comment at 0:12');
    expect(pin.textContent).toBe('0:12 · <b>Voice</b>');
    expect(pin.getAttribute('style')).toContain('left:25%');
    expect(box.querySelector('.aw-boundary').getAttribute('style')).toContain('left:50%');
    const cut = Array.from(box.querySelectorAll('.aw-ahead .aw-bar')).map(b => b.classList.contains('aw-cut'));
    expect(cut).toEqual([true, false, false, false]);
    const loop = box.querySelector('.aw-loop');
    expect(loop.hasAttribute('hidden')).toBe(false);
    // A later paint of the playhead leaves the pins and loop alone.
    globalThis.AudioWave.paint(box, { played: 0.5 });
    expect(box.querySelectorAll('.aw-pin')).toHaveLength(1);
    expect(loop.hasAttribute('hidden')).toBe(false);
    globalThis.AudioWave.paint(box, { loop: null, pins: [] });
    expect(loop.hasAttribute('hidden')).toBe(true);
    expect(box.querySelectorAll('.aw-pin')).toHaveLength(0);
  });

  it('draws one empty bar when there are no peaks yet', () => {
    box.innerHTML = globalThis.AudioWave.html([]);
    expect(box.querySelectorAll('.aw-ahead .aw-bar')).toHaveLength(1);
  });
});

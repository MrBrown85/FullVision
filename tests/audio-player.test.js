/**
 * The recording player going from one part to the next (shared/audio-player.ts). The sound's own `ended` can come after
 * the player has already moved on by its clock: it moved on twice, and a teacher never heard the part between (issue
 * 2553). Playback in a browser is e2e/audio-engine.spec.js.
 */
import './setup.js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { runInThisContext } from 'node:vm';
import { appSource } from './helpers/app-source.js';

['shared/audio-timeline.ts', 'shared/audio-player.ts'].forEach(f =>
  runInThisContext(appSource(new URL('../' + f, import.meta.url)), { filename: f }),
);

/** A sound that is loaded at once, and plays only as far as a test moves it. */
class Sound extends EventTarget {
  currentTime = 0;
  readyState = 4;
  paused = true;
  ended = false;
  seeking = false;
  load() {
    if (this.src) this.dispatchEvent(new Event('loadedmetadata'));
  }
  play() {
    this.paused = false;
    return Promise.resolve();
  }
  pause() {
    this.paused = true;
  }
  removeAttribute() {}
}

const PARTS = ['a', 'b', 'c'].map((id, i) => ({ part: { id }, from: 0, to: 10000, offset: i * 10000 }));

describe('AudioPlayer, from one part to the next', () => {
  let frames;
  let sounds;
  let player;
  let begun;
  /** What the browser does at each frame. */
  const frame = () => frames.splice(0).forEach(fn => fn());
  const settled = () => new Promise(done => setTimeout(done));

  beforeEach(async () => {
    frames = [];
    sounds = [];
    begun = [];
    vi.stubGlobal('requestAnimationFrame', fn => frames.push(fn));
    vi.stubGlobal('cancelAnimationFrame', () => {});
    vi.stubGlobal('document', {
      visibilityState: 'visible',
      createElement: () => (sounds.push(new Sound()), sounds.at(-1)),
    });
    vi.stubGlobal('AudioOutput', {
      makeBoost: () => ({ adopt() {}, close() {} }),
      playable: async src => src,
      setRate() {},
      position() {},
    });
    player = globalThis.AudioPlayer.create({ segments: PARTS, urlOf: ({ id }) => 'blob:' + id });
    player.on('part', i => begun.push(i));
    player.play();
    await settled();
  });
  afterEach(() => {
    player.destroy();
    vi.unstubAllGlobals();
  });

  it('plays every part when a sound says it ended after the player moved on', async () => {
    sounds[0].currentTime = 10;
    sounds[0].ended = true;
    frame();
    sounds[0].dispatchEvent(new Event('ended'));
    await settled();
    expect(begun).toEqual([1]);
    expect(sounds[1].paused).toBe(false);
  });

  it('moves on when the sound says so first, as with the page hidden', async () => {
    sounds[0].currentTime = 10;
    sounds[0].ended = true;
    sounds[0].dispatchEvent(new Event('ended'));
    await settled();
    expect(begun).toEqual([1]);
    expect(sounds[1].paused).toBe(false);
  });
});

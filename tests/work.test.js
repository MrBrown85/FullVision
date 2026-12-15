/**
 * work: the tests that were tests/work-*.test.js, one describe
 * block per former file, named after it. Each block keeps its own setup
 * and hooks. Merged 2026-11-11 to cut the file count (CI time).
 */
import { appSource } from './helpers/app-source.js';
import './setup.js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { WorkKept } from '../shared/work-kept.js';
import { parseHTML } from 'linkedom';
import { U, clearClass, seedClass } from './helpers/pin-save-paths.js';

describe('work-thumbs', () => {
  /**
   * shared/work-thumbs.js (S14-T1): pictures of student work through one
   * helper. Every address comes from openStudentWorkPage; one per file and
   * size is asked for once and kept while an img shows it; an answer that
   * comes after the screen moved on is never drawn.
   *
   * shared/work-kept.js (Dec 10 2026): what a holder lets go is handed back
   * to the page. A thumbnail stays in memory for the next draw, within its
   * limits; a whole page is let go.
   */

  let doc;

  let realOpen;
  let asks;
  let released;

  function file(id, path) {
    return { id, page: 1, path: path + '.jpg', thumb_path: path + '-thumb.jpg' };
  }

  // openStudentWorkPage, held by the test: each ask waits until answer().
  function fakeOpen() {
    asks = [];
    released = [];
    globalThis.openStudentWorkPage = (cid, f, which) =>
      new Promise(resolve => {
        const path = which === 'thumb' ? f.thumb_path : f.path;
        asks.push({
          cid,
          id: f.id,
          which,
          answer: bytes => resolve({ url: '/x/' + path, bytes, release: () => released.push(path) }),
          none: () => resolve(null),
        });
      });
  }

  const settle = () => new Promise(r => setTimeout(r, 0));

  function draw(files, which) {
    const root = doc.createElement('div');
    root.innerHTML = files
      .map((f, i) => '<img data-work-pic data-i="' + i + '"' + (which ? ' data-work-which="' + which + '"' : '') + '>')
      .join('');
    doc.body.appendChild(root);
    return root;
  }

  const srcs = root => [...root.querySelectorAll('img')].map(i => i.getAttribute('src'));

  beforeEach(() => {
    doc = parseHTML('<!DOCTYPE html><html><body></body></html>').document;
    realOpen = globalThis.openStudentWorkPage;
    fakeOpen();
    WorkThumbs.forget(); // nothing kept from the test before
  });
  afterEach(async () => {
    // Nothing still asked for, and nothing kept, when the next test starts.
    asks.forEach(a => a.none());
    await settle();
    WorkThumbs.forget();
    globalThis.openStudentWorkPage = realOpen;
  });

  describe('WorkThumbs.holder', () => {
    it('asks for each thumbnail once and draws it', async () => {
      const files = [file('a', 'p-a'), file('b', 'p-b')];
      const root = draw(files);
      const pics = WorkThumbs.holder();
      pics.fill(root, 'c1', img => files[Number(img.dataset.i)]);
      expect(asks.map(a => [a.cid, a.id, a.which])).toEqual([
        ['c1', 'a', 'thumb'],
        ['c1', 'b', 'thumb'],
      ]);
      asks.forEach(a => a.answer());
      await settle();
      expect(srcs(root)).toEqual(['/x/p-a-thumb.jpg', '/x/p-b-thumb.jpg']);
      expect(pics.held()).toBe(2);
    });

    it('a page opened full size asks for the page, not the thumbnail', () => {
      const files = [file('a', 'p-a')];
      const root = draw(files, 'page');
      WorkThumbs.holder().fill(root, 'c1', () => files[0]);
      expect(asks.map(a => a.which)).toEqual(['page']);
    });

    it('drawing the screen again asks for nothing new', async () => {
      const files = [file('a', 'p-a')];
      const pics = WorkThumbs.holder();
      let root = draw(files);
      pics.fill(root, 'c1', () => files[0]);
      asks[0].answer();
      await settle();
      root.remove();
      root = draw(files);
      pics.fill(root, 'c1', () => files[0]);
      expect(asks.length).toBe(1);
      expect(root.querySelector('img').getAttribute('src')).toBe('/x/p-a-thumb.jpg');
      pics.sweep();
      expect(released).toEqual([]);
    });

    it('a second img waiting on the same file gets the one answer', async () => {
      const files = [file('a', 'p-a'), file('a', 'p-a')];
      const root = draw(files);
      WorkThumbs.holder().fill(root, 'c1', img => files[Number(img.dataset.i)]);
      expect(asks.length).toBe(1);
      asks[0].answer();
      await settle();
      expect([...root.querySelectorAll('img')].every(i => i.getAttribute('src') === '/x/p-a-thumb.jpg')).toBe(true);
    });

    it('an answer after the img left the page is let go, not drawn', async () => {
      const files = [file('a', 'p-a')];
      const root = draw(files, 'page');
      const pics = WorkThumbs.holder();
      pics.fill(root, 'c1', () => files[0]);
      const img = root.querySelector('img');
      root.remove();
      asks[0].answer();
      await settle();
      expect(img.getAttribute('src')).toBe(null);
      expect(released).toEqual(['p-a.jpg']);
      expect(pics.held()).toBe(0);
    });

    it('an answer for work that changed meanwhile is let go, not drawn', async () => {
      let now = file('a', 'p-a');
      const root = draw([now], 'page');
      WorkThumbs.holder().fill(root, 'c1', () => now);
      now = file('a2', 'p-a2'); // replaced while the answer was on its way
      asks[0].answer();
      await settle();
      expect(root.querySelector('img').getAttribute('src')).toBe(null);
      expect(released).toEqual(['p-a.jpg']);
    });

    it('releaseAll lets go of what is held and of answers still on their way', async () => {
      const files = [file('a', 'p-a'), file('b', 'p-b')];
      const root = draw(files, 'page');
      const pics = WorkThumbs.holder();
      pics.fill(root, 'c1', img => files[Number(img.dataset.i)]);
      asks[0].answer();
      await settle();
      pics.releaseAll();
      expect(released).toEqual(['p-a.jpg']);
      asks[1].answer();
      await settle();
      expect(released).toEqual(['p-a.jpg', 'p-b.jpg']);
      expect(root.querySelectorAll('img')[1].getAttribute('src')).toBe(null);
      expect(pics.held()).toBe(0);
    });

    it('an answer asked for before releaseAll is not drawn in an img of the screen before it', async () => {
      const files = [file('a', 'p-a')];
      const pics = WorkThumbs.holder();
      const old = draw(files);
      pics.fill(old, 'c1', () => files[0]);
      pics.releaseAll();
      asks[0].answer();
      await settle();
      expect(srcs(old)).toEqual([null]);
      expect(pics.held()).toBe(0);
    });

    it('sweep lets go of an address no img shows any more', async () => {
      const files = [file('a', 'p-a'), file('b', 'p-b')];
      const root = draw(files, 'page');
      const pics = WorkThumbs.holder();
      pics.fill(root, 'c1', img => files[Number(img.dataset.i)]);
      asks.forEach(a => a.answer());
      await settle();
      root.querySelectorAll('img')[0].remove();
      pics.sweep();
      expect(released).toEqual(['p-a.jpg']);
      expect(pics.held()).toBe(1);
    });

    it('no address: nothing is drawn and nothing asked', async () => {
      const root = draw([null, { id: 'z' }]);
      WorkThumbs.holder().fill(root, 'c1', img => (img.dataset.i === '0' ? null : { id: 'z' }));
      expect(asks).toEqual([]);
    });

    it('a null answer leaves the img empty', async () => {
      const files = [file('a', 'p-a')];
      const root = draw(files);
      const pics = WorkThumbs.holder();
      pics.fill(root, 'c1', () => files[0]);
      asks[0].none();
      await settle();
      expect(root.querySelector('img').getAttribute('src')).toBe(null);
      expect(pics.held()).toBe(0);
      expect(WorkThumbs.kept().pictures).toBe(0);
    });

    it('names no server function', async () => {
      ['../shared/work-thumbs.js', '../shared/work-kept.js'].forEach(name => {
        const src = appSource(new URL(name, import.meta.url));
        expect(src).not.toMatch(/\bfetch\s*\(|XMLHttpRequest|sendBeacon|_writeRpc|\.rpc\(|getSupabase/);
      });
    });
  });

  describe('a redraw while the pictures are on their way', () => {
    // Colin, Dec 10 2026: a Work tab of 34 pieces sat grey. The student page drew twice in 20 ms (its own
    // draw, then the Learner Profile's answer); the answers were checked against the first draw's lookup,
    // which by then answered nothing, so every picture was fetched and thrown away.
    it('draws each answer in the second draw, by the lookup that draw gave', async () => {
      const files = [file('a', 'p-a'), file('b', 'p-b')];
      const pics = WorkThumbs.holder();
      let live = 1;
      const lookup = n => img => (live === n ? files[Number(img.dataset.i)] : null);
      const first = draw(files);
      pics.fill(first, 'c1', lookup(1));
      first.remove();
      live = 2;
      const second = draw(files);
      pics.fill(second, 'c1', lookup(2));
      expect(asks.length).toBe(2);
      asks.forEach(a => a.answer());
      await settle();
      expect(srcs(second)).toEqual(['/x/p-a-thumb.jpg', '/x/p-b-thumb.jpg']);
      expect(srcs(first)).toEqual([null, null]);
      expect(released).toEqual([]);
    });

    it('a screen let go and drawn again waits for the one answer and asks for nothing', async () => {
      const files = [file('a', 'p-a')];
      const pics = WorkThumbs.holder();
      pics.fill(draw(files), 'c1', () => files[0]);
      pics.releaseAll(); // another tab, or the whole page drawn again
      const root = draw(files);
      const next = WorkThumbs.holder();
      next.fill(root, 'c1', () => files[0]);
      expect(asks.length).toBe(1);
      asks[0].answer();
      await settle();
      expect(srcs(root)).toEqual(['/x/p-a-thumb.jpg']);
      expect(next.held()).toBe(1);
      expect(released).toEqual([]);
    });

    it('two screens that want one file ask for it once and both draw it', async () => {
      const files = [file('a', 'p-a')];
      const one = draw(files, 'page');
      const two = draw(files, 'page');
      const a = WorkThumbs.holder();
      const b = WorkThumbs.holder();
      a.fill(one, 'c1', () => files[0]);
      b.fill(two, 'c1', () => files[0]);
      expect(asks.length).toBe(1);
      asks[0].answer();
      await settle();
      expect(srcs(one).concat(srcs(two))).toEqual(['/x/p-a.jpg', '/x/p-a.jpg']);
      // A whole page goes when the last screen showing it lets go, not before.
      a.releaseAll();
      expect(released).toEqual([]);
      b.releaseAll();
      expect(released).toEqual(['p-a.jpg']);
    });
  });

  describe('an ask that never answers', () => {
    it('is asked again after 30 seconds, and its late answer is let go', async () => {
      vi.useFakeTimers();
      try {
        const files = [file('a', 'p-a')];
        const pics = WorkThumbs.holder();
        pics.fill(draw(files), 'c1', () => files[0]);
        pics.releaseAll();
        await vi.advanceTimersByTimeAsync(20000);
        const soon = draw(files);
        pics.fill(soon, 'c1', () => files[0]);
        expect(asks.length).toBe(1); // still on its way: wait for it
        pics.releaseAll();
        await vi.advanceTimersByTimeAsync(15000);
        const root = draw(files);
        pics.fill(root, 'c1', () => files[0]);
        expect(asks.length).toBe(2);
        asks[1].answer();
        await vi.advanceTimersByTimeAsync(0);
        expect(srcs(root)).toEqual(['/x/p-a-thumb.jpg']);
        asks[0].answer(); // the one that hung
        await vi.advanceTimersByTimeAsync(0);
        expect(released).toEqual(['p-a-thumb.jpg']);
        expect(srcs(root)).toEqual(['/x/p-a-thumb.jpg']);
        expect(WorkThumbs.kept().pictures).toBe(1);
      } finally {
        vi.useRealTimers();
      }
    });
  });

  describe('thumbnails kept for the page', () => {
    const LIMITS = () => WorkKept.LIMITS;

    // n thumbnails drawn by a holder and answered, each `bytes` big.
    async function show(n, bytes, cid, from) {
      const files = Array.from({ length: n }, (_, i) => file('f' + ((from || 0) + i), 'p-' + ((from || 0) + i)));
      const root = draw(files);
      const pics = WorkThumbs.holder();
      const before = asks.length;
      pics.fill(root, cid || 'c1', img => files[Number(img.dataset.i)]);
      asks.slice(before).forEach(a => a.answer(bytes));
      await settle();
      return { files, root, pics };
    }

    it('a thumbnail a screen let go is shown again with nothing asked', async () => {
      const { files, pics } = await show(2, 30000);
      pics.releaseAll(); // the teacher leaves the Work tab
      expect(released).toEqual([]);
      expect(WorkThumbs.kept()).toEqual({ pictures: 2, idle: 2, bytes: 60000 });
      const root = draw(files);
      const back = WorkThumbs.holder();
      back.fill(root, 'c1', img => files[Number(img.dataset.i)]);
      // At once, in the same turn: no grey tile on the way back.
      expect(srcs(root)).toEqual(['/x/p-0-thumb.jpg', '/x/p-1-thumb.jpg']);
      expect(asks.length).toBe(2);
      expect(WorkThumbs.kept().idle).toBe(0);
    });

    it('a thumbnail whose img left before the answer is kept for the next draw, not drawn', async () => {
      const files = [file('a', 'p-a')];
      const root = draw(files);
      WorkThumbs.holder().fill(root, 'c1', () => files[0]);
      const img = root.querySelector('img');
      root.remove();
      asks[0].answer();
      await settle();
      expect(img.getAttribute('src')).toBe(null);
      expect(released).toEqual([]);
      expect(WorkThumbs.kept().idle).toBe(1);
    });

    it('a whole page is never kept once no screen shows it', async () => {
      const files = [file('a', 'p-a')];
      const pics = WorkThumbs.holder();
      pics.fill(draw(files, 'page'), 'c1', () => files[0]);
      asks[0].answer(900000);
      await settle();
      expect(WorkThumbs.kept().pictures).toBe(1);
      pics.releaseAll();
      expect(released).toEqual(['p-a.jpg']);
      expect(WorkThumbs.kept().pictures).toBe(0);
    });

    it('past the limit on how many, the thumbnails let go longest ago go first', async () => {
      const max = LIMITS().pictures;
      const a = await show(3, 1000);
      a.pics.releaseAll();
      const b = await show(max, 1000, 'c1', 3);
      // All of b is on screen: the three let go make room.
      expect(released.sort()).toEqual(['p-0-thumb.jpg', 'p-1-thumb.jpg', 'p-2-thumb.jpg']);
      expect(WorkThumbs.kept()).toEqual({ pictures: max, idle: 0, bytes: max * 1000 });
      b.pics.releaseAll();
      expect(WorkThumbs.kept().pictures).toBe(max);
    });

    it('past the limit on bytes, the oldest go; one on screen is never taken away', async () => {
      const big = Math.floor(LIMITS().bytes / 4);
      const shownNow = await show(1, big); // stays on screen
      const idle = await show(3, big, 'c1', 1);
      idle.pics.releaseAll();
      expect(released).toEqual([]);
      const more = await show(1, big, 'c1', 4);
      more.pics.releaseAll();
      // Five would be over: the oldest idle one went, the one on screen stayed.
      expect(released).toEqual(['p-1-thumb.jpg']);
      expect(srcs(shownNow.root)).toEqual(['/x/p-0-thumb.jpg']);
      expect(WorkThumbs.kept().bytes).toBeLessThanOrEqual(LIMITS().bytes);
    });

    it('a thumbnail no screen has shown for ten minutes is let go', async () => {
      vi.useFakeTimers();
      try {
        const settleFake = () => vi.advanceTimersByTimeAsync(0);
        const files = [file('a', 'p-a'), file('b', 'p-b')];
        const root = draw(files);
        const pics = WorkThumbs.holder();
        pics.fill(root, 'c1', img => files[Number(img.dataset.i)]);
        asks.forEach(a => a.answer(1000));
        await settleFake();
        root.querySelectorAll('img')[0].remove();
        pics.sweep(); // a is idle; b is still on screen
        await vi.advanceTimersByTimeAsync(LIMITS().idleMs - 5000);
        expect(released).toEqual([]);
        await vi.advanceTimersByTimeAsync(10000);
        expect(released).toEqual(['p-a-thumb.jpg']);
        await vi.advanceTimersByTimeAsync(LIMITS().idleMs * 3);
        expect(released).toEqual(['p-a-thumb.jpg']);
        expect(srcs(root)).toEqual(['/x/p-b-thumb.jpg']);
      } finally {
        vi.useRealTimers();
      }
    });

    it('another class: the thumbnails of the class before go, but for one still on screen', async () => {
      const idle = await show(2, 1000, 'c1');
      idle.pics.releaseAll();
      const onScreen = await show(1, 1000, 'c1', 2);
      await show(1, 1000, 'c2', 3);
      expect(released.sort()).toEqual(['p-0-thumb.jpg', 'p-1-thumb.jpg']);
      // The one still shown goes as soon as its screen lets go, not kept.
      onScreen.pics.releaseAll();
      expect(released.sort()).toEqual(['p-0-thumb.jpg', 'p-1-thumb.jpg', 'p-2-thumb.jpg']);
      expect(WorkThumbs.kept()).toEqual({ pictures: 1, idle: 0, bytes: 1000 });
    });

    it('forget lets go of every thumbnail no screen shows, and of one on screen when its screen lets go', async () => {
      const idle = await show(2, 1000);
      idle.pics.releaseAll();
      const onScreen = await show(1, 1000, 'c1', 2);
      WorkThumbs.forget(); // leaving the page, as signing out does
      expect(released.sort()).toEqual(['p-0-thumb.jpg', 'p-1-thumb.jpg']);
      expect(WorkThumbs.kept().pictures).toBe(0);
      // Not handed to the next screen that wants the same file.
      const again = draw(onScreen.files);
      WorkThumbs.holder().fill(again, 'c1', () => onScreen.files[0]);
      expect(srcs(again)).toEqual([null]);
      onScreen.pics.releaseAll();
      expect(released).toContain('p-2-thumb.jpg');
    });

    it('lets go when the page is left, and keeps nothing on the device', () => {
      const src = appSource(new URL('../shared/work-kept.js', import.meta.url));
      expect(src).toMatch(/addEventListener\('pagehide', forget\)/);
      const code = src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
      expect(code).not.toMatch(/localStorage|sessionStorage|indexedDB|caches\b|_safeLSSet|document\.cookie/);
    });

    it('a page opened full size shows the kept thumbnail while it is on its way', async () => {
      const { files, pics } = await show(1, 1000);
      pics.releaseAll(); // the tab's own holder; the viewer has another
      const root = doc.createElement('div');
      root.innerHTML = '<img data-work-pic data-work-which="page" data-work-first="thumb">';
      doc.body.appendChild(root);
      const viewer = WorkThumbs.holder();
      viewer.fill(root, 'c1', () => files[0]);
      expect(srcs(root)).toEqual(['/x/p-0-thumb.jpg']);
      expect(asks.map(a => a.which)).toEqual(['thumb', 'page']);
      asks[1].answer();
      await settle();
      expect(srcs(root)).toEqual(['/x/p-0.jpg']);
    });
  });

  describe('thumbnails on screen first', () => {
    let realHeight;
    let realWidth;
    beforeEach(() => {
      realHeight = window.innerHeight;
      realWidth = window.innerWidth;
      window.innerHeight = 800;
      window.innerWidth = 1200;
    });
    afterEach(() => {
      window.innerHeight = realHeight;
      window.innerWidth = realWidth;
    });

    // Tiles 300 px tall in one column: the first three are in an 800 px window, the fourth within the strip
    // around it, the rest below.
    function place(root) {
      [...root.querySelectorAll('img')].forEach((img, i) => {
        img.getBoundingClientRect = () => ({
          top: i * 300,
          bottom: i * 300 + 280,
          left: 0,
          right: 200,
          width: 200,
          height: 280,
        });
      });
    }

    it('asks for the tiles on screen, then the rest when those are in', async () => {
      const files = Array.from({ length: 6 }, (_, i) => file('f' + i, 'p-' + i));
      const root = draw(files);
      place(root);
      const pics = WorkThumbs.holder();
      pics.fill(root, 'c1', img => files[Number(img.dataset.i)]);
      expect(asks.map(a => a.id)).toEqual(['f0', 'f1', 'f2', 'f3']);
      asks[0].answer();
      await settle();
      expect(asks.length).toBe(4);
      asks.slice(1).forEach(a => a.answer());
      await settle();
      expect(asks.map(a => a.id)).toEqual(['f0', 'f1', 'f2', 'f3', 'f4', 'f5']);
      asks.slice(4).forEach(a => a.answer());
      await settle();
      expect(srcs(root).every(s => /-thumb\.jpg$/.test(s))).toBe(true);
    });

    it('the rest do not wait on a slow answer for ever', async () => {
      vi.useFakeTimers();
      try {
        const files = Array.from({ length: 6 }, (_, i) => file('f' + i, 'p-' + i));
        const root = draw(files);
        place(root);
        WorkThumbs.holder().fill(root, 'c1', img => files[Number(img.dataset.i)]);
        expect(asks.length).toBe(4);
        await vi.advanceTimersByTimeAsync(1600);
        expect(asks.length).toBe(6);
      } finally {
        vi.useRealTimers();
      }
    });

    it('a tile with no layout is asked for at once, and a whole page always', () => {
      const files = Array.from({ length: 6 }, (_, i) => file('f' + i, 'p-' + i));
      WorkThumbs.holder().fill(draw(files), 'c1', img => files[Number(img.dataset.i)]);
      expect(asks.length).toBe(6);
      const pages = draw(files, 'page');
      place(pages);
      WorkThumbs.holder().fill(pages, 'c1', img => files[Number(img.dataset.i)]);
      expect(asks.filter(a => a.which === 'page').length).toBe(6);
    });
  });

  describe('fetched ahead (WorkThumbs.warm)', () => {
    // The Work tab's first screen, fetched while the student's page is on another tab (Dec 10 2026).
    const files = n => Array.from({ length: n }, (_, i) => file('w' + i, 'q-' + i));
    let realDemo;
    beforeEach(() => {
      realDemo = globalThis.isDemoMode;
      globalThis.isDemoMode = () => false;
    });
    afterEach(() => {
      globalThis.isDemoMode = realDemo;
      delete globalThis.navigator.connection;
    });

    it('asks once for each thumbnail and keeps it, so the next draw asks for nothing', async () => {
      const list = files(3);
      expect(WorkThumbs.warm('c1', list.concat([list[0]]))).toBe(3);
      expect(asks.map(a => [a.id, a.which])).toEqual([
        ['w0', 'thumb'],
        ['w1', 'thumb'],
        ['w2', 'thumb'],
      ]);
      asks.forEach(a => a.answer(1000));
      await settle();
      expect(WorkThumbs.kept()).toEqual({ pictures: 3, idle: 3, bytes: 3000 });
      const root = draw(list);
      WorkThumbs.holder().fill(root, 'c1', img => list[Number(img.dataset.i)]);
      expect(srcs(root)).toEqual(['/x/q-0-thumb.jpg', '/x/q-1-thumb.jpg', '/x/q-2-thumb.jpg']);
      expect(asks.length).toBe(3);
    });

    it('asks nothing for a file kept, on its way, or with no thumbnail', async () => {
      const list = files(3);
      const pics = WorkThumbs.holder();
      pics.fill(draw(list.slice(0, 1)), 'c1', () => list[0]); // on its way
      WorkThumbs.warm('c1', [list[1]]);
      asks[1].answer(1000);
      await settle(); // kept
      const noThumb = { id: 'w9', page: 1, path: 'q-9.jpg' };
      expect(WorkThumbs.warm('c1', [list[0], list[1], noThumb, null])).toBe(0);
      expect(asks.length).toBe(2);
      expect(WorkThumbs.warm('c1', list)).toBe(1);
      expect(asks.map(a => a.id)).toEqual(['w0', 'w1', 'w2']);
    });

    it('asks only for what fits in the keep, and lets nothing kept go', async () => {
      const max = WorkKept.LIMITS.pictures;
      const shownNow = WorkThumbs.holder();
      const many = Array.from({ length: max - 2 }, (_, i) => file('k' + i, 'k-' + i));
      shownNow.fill(draw(many), 'c1', img => many[Number(img.dataset.i)]);
      asks.forEach(a => a.answer(1000));
      await settle();
      shownNow.releaseAll(); // idle, kept
      expect(WorkKept.room()).toBe(2);
      expect(WorkThumbs.warm('c1', files(5))).toBe(2);
      expect(WorkKept.room()).toBe(0);
      asks.slice(max - 2).forEach(a => a.answer(1000));
      await settle();
      expect(released).toEqual([]);
      expect(WorkThumbs.kept().pictures).toBe(max);
      expect(WorkThumbs.warm('c1', files(8))).toBe(0);
    });

    it('asks nothing when the keep is full by bytes', async () => {
      const big = Math.floor(WorkKept.LIMITS.bytes / 4);
      const pics = WorkThumbs.holder();
      const four = files(4);
      pics.fill(draw(four), 'c1', img => four[Number(img.dataset.i)]);
      asks.forEach(a => a.answer(big));
      await settle();
      expect(WorkKept.room()).toBe(0);
      expect(WorkThumbs.warm('c1', [file('x', 'q-x')])).toBe(0);
    });

    it('asks nothing in Demo Mode: its sample files are on the site already', () => {
      globalThis.isDemoMode = () => true;
      expect(WorkThumbs.warm('c1', files(3))).toBe(0);
      expect(asks).toEqual([]);
    });

    it('asks nothing on a connection set to save data, or a slow one', () => {
      Object.defineProperty(globalThis.navigator, 'connection', { value: { saveData: true }, configurable: true });
      expect(WorkThumbs.warm('c1', files(3))).toBe(0);
      Object.defineProperty(globalThis.navigator, 'connection', {
        value: { saveData: false, effectiveType: 'slow-2g' },
        configurable: true,
      });
      expect(WorkThumbs.warm('c1', files(3))).toBe(0);
      Object.defineProperty(globalThis.navigator, 'connection', {
        value: { saveData: false, effectiveType: '4g' },
        configurable: true,
      });
      expect(WorkThumbs.warm('c1', files(3))).toBe(3);
    });

    describe('warmLater', () => {
      let idle;
      let realIdle;
      let realCancel;
      beforeEach(() => {
        idle = [];
        realIdle = globalThis.requestIdleCallback;
        realCancel = globalThis.cancelIdleCallback;
        globalThis.requestIdleCallback = (fn, opts) => idle.push({ fn, opts, gone: false }) - 1;
        globalThis.cancelIdleCallback = n => (idle[n].gone = true);
      });
      afterEach(() => {
        globalThis.requestIdleCallback = realIdle;
        globalThis.cancelIdleCallback = realCancel;
      });
      const runIdle = () => idle.filter(i => !i.gone).forEach(i => ((i.gone = true), i.fn()));

      it('waits for idle time, and reads the files only then', () => {
        let read = 0;
        WorkThumbs.warmLater('c1', () => (read++, files(2)));
        expect(asks).toEqual([]);
        expect(read).toBe(0);
        expect(idle[0].opts.timeout).toBeGreaterThan(0);
        runIdle();
        expect(read).toBe(1);
        expect(asks.map(a => a.id)).toEqual(['w0', 'w1']);
      });

      it('never more than one student ahead: a second call takes the place of the first', () => {
        const bob = [file('b0', 'bob-0')];
        WorkThumbs.warmLater('c1', () => files(2));
        WorkThumbs.warmLater('c1', () => bob);
        runIdle();
        expect(asks.map(a => a.id)).toEqual(['b0']);
      });

      it('a short timeout where the browser has no idle callback', async () => {
        delete globalThis.requestIdleCallback;
        vi.useFakeTimers();
        try {
          WorkThumbs.warmLater('c1', () => files(1));
          expect(asks).toEqual([]);
          await vi.advanceTimersByTimeAsync(400);
          expect(asks.map(a => a.id)).toEqual(['w0']);
        } finally {
          vi.useRealTimers();
        }
      });

      it('schedules nothing in Demo Mode', () => {
        globalThis.isDemoMode = () => true;
        WorkThumbs.warmLater('c1', () => files(1));
        expect(idle).toEqual([]);
      });
    });
  });
});

describe('work-wall-groups', () => {
  /**
   * S14 follow-up: the Work Wall counts a group once.
   *
   * On a One per Group piece a pair that sent one piece of work is one piece
   * to grade. GraderWork (shared/grader.js) counts it once; the grader, the
   * gradebook, the dashboard and the phone all say so. The wall's To Grade
   * and Not In pills, and the cards its To Grade filter shows, must say the
   * same. Before this change the wall counted the pair as two.
   */

  const CID = U(1);
  const PIECE = U(31);
  const Q = U(41);
  const NAMES = ['Aiden', 'Olivia', 'Ines', 'Marcus', 'Sofia', 'Tom', 'Uma'];
  const S = NAMES.map((_, i) => U(101 + i));
  const [AIDEN, OLIVIA, INES, MARCUS, SOFIA] = S;

  let doc;
  let stubDocument;
  let wasDemo;
  let realPA;

  const text = el => el.textContent.replace(/\s+/g, ' ').trim();
  const $ = sel => doc.querySelector(sel);
  const $$ = sel => [...doc.querySelectorAll(sel)];
  const click = el => el.dispatchEvent(new doc.defaultView.Event('click', { bubbles: true }));
  const pill = f => $('.ww-pill[data-filter="' + f + '"]');

  function sub(sid, n) {
    return {
      id: 'w' + n,
      assessment_id: PIECE,
      enrollment_id: sid,
      version: 1,
      state: 'sent',
      sent_by: 'student',
      on_paper: false,
      sent_at: '2026-11-03T18:0' + n + ':00Z',
      created_at: '2026-11-03T18:0' + n + ':00Z',
      files: [{ id: 'p' + n, page: 1, path: 'p' + n + '.jpg', thumb_path: 'p' + n + '-thumb.jpg' }],
    };
  }

  // Aiden and Olivia are a pair; Aiden sent for both. Ines, Marcus and Sofia
  // sent their own; Tom and Uma sent nothing.
  function seed({ groupWork = 'group', sender = AIDEN } = {}) {
    seedClass(CID, {
      students: S.map((id, i) => ({ id, firstName: NAMES[i], lastName: String.fromCharCode(65 + i) + 'son' })),
      learningMaps: {
        subjects: [],
        sections: [{ id: U(51), name: 'Light', tags: [{ id: Q, label: 'Refraction', text: 'Bend light' }] }],
        _customized: true,
        _version: 1,
        _flatVersion: 2,
      },
      assessments: [
        {
          id: PIECE,
          title: 'Light Lab',
          tagIds: [Q],
          date: '2026-11-03',
          collaboration: 'pair',
          pairs: [[AIDEN, OLIVIA]],
        },
      ],
      courseConfigs: { student_page_enabled: true, return_grades: 'on_return' },
    });
    saveDemoStudentWork(CID, {
      course: { send_work: true },
      assessments: [{ id: PIECE, students_send: 'photos', group_work: groupWork }],
      submissions: [sub(sender, 1), sub(INES, 2), sub(MARCUS, 3), sub(SOFIA, 4)],
    });
    clearProfCache();
  }

  beforeEach(() => {
    localStorage.clear();
    wasDemo = window.isDemoMode;
    window.isDemoMode = () => true;
    stubDocument = globalThis.document;
    doc = parseHTML('<!DOCTYPE html><html><body><div id="main"></div></body></html>').document;
    globalThis.document = doc;
    globalThis.requestAnimationFrame = fn => fn();
    realPA = window.PageAssignments;
    window.PageAssignments = { openGrader: () => {}, graderOpen: () => false };
  });
  afterEach(() => {
    WorkWall.close(true);
    window.PageAssignments = realPA;
    globalThis.document = stubDocument;
    clearClass(CID);
    localStorage.clear();
    window.isDemoMode = wasDemo;
  });

  describe('the Work Wall on a pair', () => {
    it("To Grade and Not In are GraderWork's: the pair counts once", () => {
      seed();
      const c = GraderWork.workCounts(CID, PIECE);
      expect([c.tograde, c.groups, c.notin]).toEqual([4, 1, 2]);
      WorkWall.open(CID, PIECE);
      expect(text(pill('tograde'))).toBe('To Grade ' + c.tograde);
      expect(text(pill('notin'))).toBe('Not In ' + c.notin);
      // All still has a card per student.
      expect(text(pill('all'))).toBe('All 7');
      expect($$('.ww-card').length).toBe(7);
    });

    it('the To Grade filter shows a card per piece of work: the pair once, by the one who sent', () => {
      seed();
      WorkWall.open(CID, PIECE);
      click(pill('tograde'));
      const shown = $$('.ww-card').map(el => el.getAttribute('data-sid'));
      expect(shown.length).toBe(GraderWork.workCounts(CID, PIECE).tograde);
      expect(shown).toContain(AIDEN);
      expect(shown).not.toContain(OLIVIA);
      expect(shown).toEqual(expect.arrayContaining([INES, MARCUS, SOFIA]));
    });

    it('the card that stands for the pair is the one with the work, whoever is first by name', () => {
      seed({ sender: OLIVIA });
      WorkWall.open(CID, PIECE);
      click(pill('tograde'));
      const shown = $$('.ww-card').map(el => el.getAttribute('data-sid'));
      expect(shown).toContain(OLIVIA);
      expect(shown).not.toContain(AIDEN);
      expect($('.ww-card[data-sid="' + OLIVIA + '"] img')).not.toBeNull();
    });

    it('a member graded separately is their own piece again, on the wall as in GraderWork', () => {
      seed();
      Grader.gradeSeparately(CID, PIECE, OLIVIA);
      const c = GraderWork.workCounts(CID, PIECE);
      expect(c.tograde).toBe(5);
      WorkWall.open(CID, PIECE);
      expect(text(pill('tograde'))).toBe('To Grade 5');
      click(pill('tograde'));
      expect($$('.ww-card').length).toBe(5);
    });

    it('on Each Student nothing is merged: Olivia sent nothing and is Not In', () => {
      seed({ groupWork: 'each' });
      const c = GraderWork.workCounts(CID, PIECE);
      WorkWall.open(CID, PIECE);
      expect(text(pill('tograde'))).toBe('To Grade ' + c.tograde);
      expect(text(pill('notin'))).toBe('Not In ' + c.notin);
      expect(c.ids.notin).toContain(OLIVIA);
    });
  });
});

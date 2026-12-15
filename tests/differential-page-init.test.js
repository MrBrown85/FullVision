/**
 * scripts/differential/page-init.js counts the page's real work still on its
 * way (window.__diffPending), so the differential run moves the clock only
 * when there is none. The router's on-demand modules load with import()
 * (teacher/router-imports.js), which is neither a tag nor a fetch: each
 * loader is counted while it is on its way. Seed 1's step 600 read the
 * Assignments roster with no grades because one was not (Dec 11 2026).
 */
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const SRC = readFileSync(new URL('../scripts/differential/page-init.js', import.meta.url), 'utf-8');

function page() {
  const store = new Map();
  const win = {
    localStorage: {
      getItem: k => (store.has(k) ? store.get(k) : null),
      setItem: (k, v) => store.set(k, String(v)),
    },
    setTimeout: (fn, ms) => setTimeout(fn, ms),
  };
  const ctx = vm.createContext({
    window: win,
    document: { readyState: 'complete' },
    MutationObserver: class {
      observe() {}
    },
    Math,
    Promise,
  });
  vm.runInContext(SRC + '\ndifferentialPageInit({ seed: 1 });', ctx);
  return win;
}

describe('page-init: the router’s import() loads count as real work', () => {
  it('counts a loader from its call until its promise settles', async () => {
    const win = page();
    let finish;
    win.RouterImports = { '/teacher/a.js': () => new Promise(r => (finish = r)) };
    expect(win.__diffPending).toBe(0);
    const p = win.RouterImports['/teacher/a.js']();
    expect(win.__diffPending).toBe(1);
    finish();
    await p;
    await Promise.resolve();
    expect(win.__diffPending).toBe(0);
  });

  it('counts a failed load down once, and gives the caller the same failure', async () => {
    const win = page();
    win.RouterImports = { '/teacher/b.js': () => Promise.reject(new Error('offline')) };
    await expect(win.RouterImports['/teacher/b.js']()).rejects.toThrow('offline');
    await Promise.resolve();
    expect(win.__diffPending).toBe(0);
  });

  it('keeps the object the page set, and wraps a loader only once', () => {
    const win = page();
    const loaders = { '/teacher/c.js': () => Promise.resolve() };
    win.RouterImports = loaders;
    const once = loaders['/teacher/c.js'];
    win.RouterImports = loaders;
    expect(win.RouterImports).toBe(loaders);
    expect(loaders['/teacher/c.js']).toBe(once);
  });
});

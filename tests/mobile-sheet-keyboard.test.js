/**
 * teacher-mobile/pin-page.js: a sheet stays above the on-screen keyboard. The
 * keyboard shrinks only the visual viewport, so a sheet fixed to the bottom
 * stayed under it with its field (Colin, Dec 6 2026, Write a Bulletin from the
 * Home Screen). pin-page.js sets --m-kb (how much of the bottom the keyboard
 * covers), --m-vvh (the height left) and html.m-kb-up, which styles.css lifts
 * and fits .m-sheet by, and brings the field being typed in into sight.
 */
import { appSource } from './helpers/app-source.js';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { describe, expect, it } from 'vitest';

const css = readFileSync('teacher-mobile/styles.css', 'utf8');

function phone() {
  const vvOn = {};
  const docOn = {};
  const props = {};
  const classes = new Set();
  const seen = [];
  class HTMLElement {}
  const field = new HTMLElement();
  field.closest = sel => (sel === '.m-sheet' ? {} : null);
  field.scrollIntoView = o => seen.push(o);
  const vv = { height: 844, offsetTop: 0, addEventListener: (t, fn) => (vvOn[t] = fn) };
  const root = {
    clientHeight: 844,
    style: { setProperty: (k, v) => (props[k] = v) },
    classList: { toggle: (c, on) => (on ? classes.add(c) : classes.delete(c)) },
  };
  const doc = {
    documentElement: root,
    activeElement: null,
    addEventListener: (t, fn) => (docOn[t] = fn),
  };
  const win = {
    visualViewport: vv,
    document: doc,
    HTMLElement,
    history: {},
    scrollX: 0,
    scrollY: 0,
    scrollTo() {},
    addEventListener() {},
    setTimeout,
    // At once; the 0 it returns is the frame id, already used.
    requestAnimationFrame: fn => (fn(), 0),
  };
  win.window = win;
  vm.runInNewContext(appSource('teacher-mobile/pin-page.js'), win);
  return { vv, vvOn, doc, docOn, props, classes, field, seen };
}

describe('a sheet over the keyboard', () => {
  it('with no keyboard nothing is lifted', () => {
    const p = phone();
    expect(p.props['--m-kb']).toBe('0px');
    expect(p.classes.has('m-kb-up')).toBe(false);
  });

  it('the keyboard up: the sheet is lifted by what it covers and fits what is left, and the field is shown', () => {
    const p = phone();
    p.doc.activeElement = p.field;
    p.vv.height = 508;
    p.vvOn.resize();
    expect(p.props['--m-kb']).toBe('336px');
    expect(p.props['--m-vvh']).toBe('508px');
    expect(p.classes.has('m-kb-up')).toBe(true);
    expect(p.seen).toEqual([{ block: 'nearest' }]);
  });

  it('a page iOS has panned up: the lift counts the pan', () => {
    const p = phone();
    p.vv.height = 508;
    p.vv.offsetTop = 100;
    p.vvOn.scroll();
    expect(p.props['--m-kb']).toBe('236px');
  });

  it('the keyboard down again: the sheet goes back to the bottom', () => {
    const p = phone();
    p.vv.height = 508;
    p.vvOn.resize();
    p.vv.height = 844;
    p.vvOn.resize();
    expect(p.props['--m-kb']).toBe('0px');
    expect(p.classes.has('m-kb-up')).toBe(false);
  });

  it('styles.css lifts and fits .m-sheet by them', () => {
    const at = css.indexOf('html.m-kb-up .m-sheet {');
    expect(at).toBeGreaterThan(0);
    const body = css.slice(at, css.indexOf('}', at));
    expect(body).toMatch(/bottom:\s*var\(--m-kb, 0px\);/);
    expect(body).toMatch(/max-height:\s*calc\(var\(--m-vvh, 100dvh\) - 12px\);/);
  });
});

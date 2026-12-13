/**
 * shared/module-script.js: the script tag for an app file fetched on demand that is a module. Its preload link goes
 * into the page first, at the script's own address (e2e/modules-pilot.spec.js fails a module tag without one, and a
 * second address would fetch the file twice); the script comes back out of the page, for the caller's onload.
 */
import './setup.js';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { moduleScript } from '../shared/module-script.js';

describe('moduleScript', () => {
  /** @type {any[]} */
  let added;
  beforeEach(() => {
    added = [];
    // The test page has no <head>: this one keeps what is added to it.
    document.head = { appendChild: el => (added.push(el), el) };
  });
  afterEach(() => {
    delete document.head;
  });

  it('adds the preload link at the address the module script loads, and leaves the script to the caller', () => {
    const el = moduleScript('/shared/bank-sets.js');
    expect(el.type).toBe('module');
    expect(el.src).toBe('/shared/bank-sets.js');
    expect(added).toHaveLength(1);
    expect(added[0]).not.toBe(el);
    expect(added[0].rel).toBe('modulepreload');
    expect(added[0].href).toBe(el.src);
  });

  it('keeps an address with its version, as Demo Mode asks for the sample class', () => {
    const el = moduleScript('/shared/seed-data.js?v=48');
    expect(el.src).toBe('/shared/seed-data.js?v=48');
    expect(added[0].href).toBe(el.src);
  });

  it('is on window for the tests that run an importer as text', () => {
    expect(window.moduleScript).toBe(moduleScript);
  });
});

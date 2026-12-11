/**
 * tests/helpers/calc-as-script.js: inside a block that asks for it, calc.js's globals are a copy run from the same
 * text as a classic script, whose own calls go through the global, so a test's stand-in reaches them; outside, they
 * are the module's, whose own calls do not. The caches are one set either way.
 */
import './setup.js';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { describe, expect, it } from 'vitest';
import { calcAsScript } from './helpers/calc-as-script.js';

const calc = await import(pathToFileURL(resolve(import.meta.dirname, '..', 'shared/calc.js')).href);
const CID = 'cas-class';

/* studentGradeSummary reads the overall level through getOverallProficiency, a calc.js function of its own. */
function withStandIn(level, read) {
  const was = globalThis.getOverallProficiency;
  globalThis.getOverallProficiency = () => level;
  try {
    return read();
  } finally {
    globalThis.getOverallProficiency = was;
  }
}

describe('outside a block that asks for it', () => {
  it("calc.js's globals are the module's, and a stand-in does not reach the module's own calls", () => {
    expect(globalThis.studentGradeSummary).toBe(calc.studentGradeSummary);
    expect(withStandIn(3.4, () => studentGradeSummary(CID, 's1')).text).not.toBe('3.4');
  });
});

describe('inside a block that asks for it', () => {
  calcAsScript();

  it("calc.js's globals are the script copy, and a stand-in reaches its calls, as when calc.js was a script", () => {
    expect(globalThis.studentGradeSummary).not.toBe(calc.studentGradeSummary);
    expect(withStandIn(3.4, () => studentGradeSummary(CID, 's1')).text).toBe('3.4');
  });

  it("the caches are the module's one set", () => {
    clearProfCache();
    expect(calc._courseLetterCache).toEqual({});
    globalThis._courseLetterCache = { marker: 1 };
    expect(calc._courseLetterCache).toEqual({ marker: 1 });
    clearProfCache();
    expect(calc._courseLetterCache).toEqual({});
  });
});

describe('after that block', () => {
  it("calc.js's globals are the module's again", () => {
    expect(globalThis.studentGradeSummary).toBe(calc.studentGradeSummary);
    expect(globalThis.clearProfCache).toBe(calc.clearProfCache);
    expect(withStandIn(3.4, () => studentGradeSummary(CID, 's1')).text).not.toBe('3.4');
  });
});

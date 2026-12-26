/**
 * The comment engine with no window and no document, as the Mac app runs it. The data layer is loaded first, as it is
 * there; then both are taken away, and the engine's files are loaded afresh and draft three classes.
 */
import './setup.js';
import { readFileSync } from 'node:fs';
import { Linter } from 'eslint';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { codeOf } from '../scripts/source-code.mjs';
import { draftClass, dropClasses, seedClasses } from './helpers/comment-engine-classes.js';

const FILES = ['comment-realiser', 'comment-lint', 'comment-bank-families', 'comment-bank-habits', 'comment-bank'];
const was = globalThis.courseToday;
const page = { window: globalThis.window, document: globalThis.document };
let cids, onPage, engine;

beforeAll(async () => {
  localStorage.clear();
  cids = seedClasses();
  onPage = (await import('../teacher/comment-bank.ts?on-page')).CommentBank;
  delete globalThis.window;
  delete globalThis.document;
  await import('../teacher/report-blocks.ts?no-page');
  await import('../teacher/comment-realiser.ts?no-page');
  await import('../teacher/comment-lint.ts?no-page');
  await import('../teacher/comment-bank-families.ts?no-page');
  await import('../teacher/comment-bank-habits.ts?no-page');
  engine = (await import('../teacher/comment-bank.ts?no-page')).CommentBank;
});
afterAll(() => {
  Object.assign(globalThis, page);
  dropClasses();
  globalThis.courseToday = was;
});

describe('the comment engine with no page', () => {
  it('imports every name it reads, so none is found on window', () => {
    for (const name of FILES) {
      const code = codeOf(name + '.ts', readFileSync(new URL(`../teacher/${name}.ts`, import.meta.url), 'utf-8'));
      const found = new Linter().verify(code, { rules: { 'no-undef': ['error', { typeof: true }] } });
      expect(found.map(m => `${name}:${m.line} ${m.message}`)).toEqual([]);
    }
  });

  it('drafts each class as it does on a page, from facts that are plain words and values', () => {
    expect(typeof window + typeof document).toBe('undefinedundefined');
    for (const cid of cids)
      for (const report of [1, 2]) {
        const here = draftClass(engine, cid, report);
        expect(here).toEqual(draftClass(onPage, cid, report));
        for (const { facts } of here) expect(JSON.parse(JSON.stringify(facts))).toEqual(facts);
      }
  });

  it('refuses to draft until all its wording is here, and never names a sensitive competency', async () => {
    const [st] = getStudents('engine-both');
    // The one competency this student has is the sensitive one (Substance Use Causes).
    const facts = engine.facts('engine-both', st, 'term-2');
    const only = { ...facts, comps: facts.comps.filter(c => c.bankId === 'bc.phe10.cc.19') };
    expect(only.comps).toHaveLength(1);
    const draft = () => engine.draftFrom(only, { habits: {} }, { seed: 1 }).text;
    const saved = { BANK_SETS: globalThis.BANK_SETS, COMMENT_BANK: globalThis.COMMENT_BANK };
    for (const missing of Object.keys(saved)) {
      globalThis[missing] = null;
      expect(draft, missing).toThrow('The comment wording has not loaded');
      globalThis[missing] = saved[missing];
    }
    await expect(engine.loadWording()).resolves.toBe(true);
    expect(draft()).not.toMatch(/substance/i);
  });
});

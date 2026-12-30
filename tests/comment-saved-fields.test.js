/**
 * What is saved beside a comment (shared/data.ts), and read back with the class: a student reported on IE, language goals
 * or IEP goals with an IE's deadline, and the record of what an approved comment was built from. What a comment says of
 * them: tests/comment-bank-ie-goals.test.js and tests/comment-approval-record.test.js.
 */
import './setup.js';
import { describe, expect, it } from 'vitest';

const APPROVED_AT = '2026-10-28T18:00:00.000Z';

describe('saving the reporting basis (shared/data.ts)', () => {
  it('sends the basis and the deadline together, an IE without a deadline too (Step 1b)', () => {
    expect(_termRatingPatch({ reportingBasis: 'ie', ieDeadline: '2026-12-18' })).toEqual({
      reportingBasis: 'ie',
      ieDeadline: '2026-12-18',
    });
    expect(_termRatingPatch({ reportingBasis: 'ie', ieDeadline: null })).toEqual({
      reportingBasis: 'ie',
      ieDeadline: null,
    });
    expect(_termRatingPatch({ reportingBasis: 'language_goals', ieDeadline: null })).toEqual({
      reportingBasis: 'language_goals',
      ieDeadline: null,
    });
  });

  it('writes reporting_basis and ie_deadline on the wire', async () => {
    const calls = [];
    const was = { getSupabase: globalThis.getSupabase, use: _useSupabase };
    _useSupabase = true;
    globalThis.getSupabase = () => ({
      rpc(name, payload) {
        calls.push({ name, payload });
        return Promise.resolve({ data: null, error: null });
      },
    });
    try {
      await window.v2.saveTermRating('11111111-1111-1111-1111-111111111111', 1, {
        reportingBasis: 'ie',
        ieDeadline: '2026-12-18',
      });
    } finally {
      globalThis.getSupabase = was.getSupabase;
      _useSupabase = was.use;
    }
    const call = calls.find(c => c.name === 'save_term_rating');
    expect(call.payload.p_payload).toEqual({ reporting_basis: 'ie', ie_deadline: '2026-12-18' });
  });

  it('reads the columns from the class bundle, and keeps this device’s copy when they are missing', () => {
    const ENR = '22222222-2222-2222-2222-222222222222';
    const cid = 'course-bundle-basis';
    _cache.termRatings[cid] = { [ENR]: { 'term-1': { reportingBasis: 'iep_goals', ieDeadline: null } } };
    _applyBundleTermRatings(cid, [{ enrollment_id: ENR, term: 1, narrative_html: 'x' }]);
    expect(getStudentTermRating(cid, ENR, 'term-1')).toMatchObject({ reportingBasis: 'iep_goals', ieDeadline: null });
    _applyBundleTermRatings(cid, [
      { enrollment_id: ENR, term: 1, narrative_html: 'x', reporting_basis: 'ie', ie_deadline: '2026-12-18' },
    ]);
    expect(getStudentTermRating(cid, ENR, 'term-1')).toMatchObject({
      reportingBasis: 'ie',
      ieDeadline: '2026-12-18',
    });
    delete _cache.termRatings[cid];
  });
});

describe('saving the record (shared/data.ts)', () => {
  it('sends draft_meta with the approval, and a server without the column ignores it', async () => {
    const meta = { sentences: [{ id: 'gr01' }], slots: {}, class_sentences: {}, facts_hash: 'h1.2' };
    expect(_termRatingPatch({ approvedAt: APPROVED_AT, draftMeta: meta })).toEqual({ approved: true, draftMeta: meta });
    const calls = [];
    const was = { getSupabase: globalThis.getSupabase, use: _useSupabase };
    _useSupabase = true;
    globalThis.getSupabase = () => ({
      rpc(name, payload) {
        calls.push({ name, payload });
        return Promise.resolve({ data: null, error: null });
      },
    });
    try {
      await window.v2.saveTermRating('11111111-1111-1111-1111-111111111111', 1, { approved: true, draftMeta: meta });
      await window.v2.saveTermRating('11111111-1111-1111-1111-111111111111', 1, { draftMeta: 'bad' });
    } finally {
      globalThis.getSupabase = was.getSupabase;
      _useSupabase = was.use;
    }
    const sent = calls.filter(c => c.name === 'save_term_rating').map(c => c.payload.p_payload);
    expect(sent[0]).toEqual({ approved: true, draft_meta: meta });
    expect(sent[1]).toEqual({ draft_meta: null });
  });

  it('reads draft_meta from the class bundle, and keeps this device’s copy when the column is missing', () => {
    const ENR = '33333333-3333-3333-3333-333333333333';
    const cid = 'course-bundle-meta';
    const mine = { sentences: [{ id: 'gr01' }], facts_hash: 'h1.2' };
    _cache.termRatings[cid] = { [ENR]: { 'term-1': { draftMeta: mine } } };
    _applyBundleTermRatings(cid, [{ enrollment_id: ENR, term: 1, narrative_html: 'x' }]);
    expect(getStudentTermRating(cid, ENR, 'term-1').draftMeta).toEqual(mine);
    const theirs = { sentences: [{ id: 'gr02' }], facts_hash: 'h3.4' };
    _applyBundleTermRatings(cid, [{ enrollment_id: ENR, term: 1, narrative_html: 'x', draft_meta: theirs }]);
    expect(getStudentTermRating(cid, ENR, 'term-1').draftMeta).toEqual(theirs);
    _applyBundleTermRatings(cid, [{ enrollment_id: ENR, term: 1, narrative_html: 'x', draft_meta: null }]);
    expect(getStudentTermRating(cid, ENR, 'term-1').draftMeta).toBeNull();
    delete _cache.termRatings[cid];
  });
});

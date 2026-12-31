/**
 * scripts/check-db-drift.mjs — the comparison logic. CI runs the script
 * itself against the live database when the FV_SCHEMA_READER_URL secret is
 * set; these tests cover what it extracts and how it decides.
 */
import { describe, expect, it } from 'vitest';
import { readFileSync, readdirSync } from 'fs';
import { resolve, dirname, join } from 'path';
import { fileURLToPath } from 'url';
import { CLIENT_SOURCES, extractRpcNames, findDrift } from '../scripts/check-db-drift.mjs';
import { isCodeFile } from '../scripts/source-code.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');

describe('extractRpcNames', () => {
  it('finds every call form, including a name on the next line', () => {
    const src = [
      "_writeRpc('upsert_score', { p_value: 3 });",
      "_rpcOrNoop('delete_subject', { p_id: id });",
      "_callRpcWithAuthGuard('save_term_rating', payload);",
      "sb.rpc('get_gradebook', { p_course_id: cid });",
      "var createPromise = _writeRpc(\n  'create_course',\n  params,\n);",
      "ops.push({ rpc: 'upsert_tag_score', params: p });",
      "ops.push('not_an_rpc');",
    ].join('\n');
    expect([...extractRpcNames(src)].sort()).toEqual([
      'create_course',
      'delete_subject',
      'get_gradebook',
      'save_term_rating',
      'upsert_score',
      'upsert_tag_score',
    ]);
  });

  it('finds the RPCs the app actually calls', () => {
    const names = new Set();
    // The old computer app's folder, out of use, adds none of these.
    for (const entry of CLIENT_SOURCES.filter(folder => folder !== 'teacher')) {
      const full = join(root, entry);
      const files = /\.(js|ts)$/.test(entry)
        ? [full]
        : readdirSync(full)
            .filter(f => isCodeFile(f))
            .map(f => join(full, f));
      files.forEach(f => extractRpcNames(readFileSync(f, 'utf-8')).forEach(n => names.add(n)));
    }
    for (const known of [
      'create_course',
      'delete_custom_tag',
      'delete_course',
      'bootstrap_teacher',
      'get_gradebook',
      'upsert_tag_score',
      'upsert_rubric_score',
    ]) {
      expect(names.has(known)).toBe(true);
    }
  });
});

describe('findDrift', () => {
  it('reports RPCs missing from the database', () => {
    const drift = findDrift({
      calledRpcs: new Set(['upsert_score', 'delete_custom_tag']),
      liveFunctions: ['upsert_score'],
    });
    expect(drift.missingRpcs).toEqual(['delete_custom_tag']);
  });

  it('passes when everything matches', () => {
    const drift = findDrift({
      calledRpcs: new Set(['upsert_score']),
      liveFunctions: ['upsert_score', 'get_gradebook'],
    });
    expect(drift.missingRpcs).toEqual([]);
  });
});

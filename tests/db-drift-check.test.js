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
      "await ask('exchange', { p_class: id });",
      "const read = id => ask('class_cards', { p_class: id });",
      "await ask('run', sounds);",
      "sb.rpc('bootstrap_teacher', { p_email: email });",
      "sb.rpc(\n  'restore_teacher',\n  {},\n);",
      "ops.push('not_an_rpc');",
    ].join('\n');
    expect([...extractRpcNames(src)].sort()).toEqual([
      'bootstrap_teacher',
      'class_cards',
      'exchange',
      'restore_teacher',
    ]);
  });

  it('finds the RPCs the app actually calls', () => {
    const names = new Set();
    for (const entry of CLIENT_SOURCES) {
      const full = join(root, entry);
      const files = /\.(js|ts)$/.test(entry)
        ? [full]
        : readdirSync(full)
            .filter(f => isCodeFile(f))
            .map(f => join(full, f));
      files.forEach(f => extractRpcNames(readFileSync(f, 'utf-8')).forEach(n => names.add(n)));
    }
    for (const known of ['exchange', 'my_classes', 'class_cards', 'files_arrived', 'bootstrap_teacher']) {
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

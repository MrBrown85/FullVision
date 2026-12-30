/**
 * The files that may name a student card's calls: the shared data file, once
 * each, and nothing in it or in the screens' own file keeps a code.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

describe('what the files name', () => {
  const source = file => readFileSync(new URL('../' + file, import.meta.url), 'utf-8');

  it('shared/data.ts: the two card RPCs once each, teacher-cards once, and no RPC the migration drops', () => {
    const src = source('shared/data-student-cards.ts');
    expect(src.match(/_callRpcWithAuthGuard\('list_student_cards'/g).length).toBe(1);
    expect(src.match(/_writeRpc\('mark_student_cards_printed'/g).length).toBe(1);
    expect(src.match(/functions\/v1\/teacher-cards\?forceFunctionRegion=ca-central-1/g).length).toBe(1);
    expect(src).not.toMatch(/issue_student_cards|reissue_student_card/);
    // Unlock, Unlock All and Cards Work Until through the outbox, once each, named at the call.
    expect(src.match(/_writeRpc\('unlock_student_card'/g).length).toBe(1);
    expect(src.match(/_writeRpc\('unlock_all_student_cards'/g).length).toBe(1);
    expect(src.match(/_writeRpc\('set_cards_work_until'/g).length).toBe(1);
    // The screens' own file reaches the cards only through that one, and keeps codes nowhere.
    const screens = source('data-api/cards.ts');
    expect(screens).toContain("from '../shared/data-student-cards.ts'");
    expect(screens).not.toMatch(/\bfetch\s*\(|XMLHttpRequest|sendBeacon|_writeRpc|\.rpc\(|getSupabase/);
    expect(screens).not.toMatch(/localStorage|sessionStorage|indexedDB|Sentry|console\.|v2Queue/);
  });

  it('the database drift check sees every card RPC the client calls', async () => {
    const { extractRpcNames } = await import('../scripts/check-db-drift.mjs');
    const names = extractRpcNames(source('shared/data-student-cards.ts'));
    [
      'list_student_cards',
      'mark_student_cards_printed',
      'unlock_student_card',
      'unlock_all_student_cards',
      'set_cards_work_until',
    ].forEach(name => expect(names.has(name), name).toBe(true));
  });

  it('the card block keeps no reply anywhere: no storage, outbox or Sentry inside makeStudentCards', () => {
    const src = source('shared/data-student-cards.ts');
    const block = src.slice(src.indexOf('function _teacherCardsUrl'), src.indexOf('function markStudentCardsPrinted'));
    expect(block).not.toMatch(/localStorage|sessionStorage|indexedDB|_safeLSSet|_writeRpc|v2Queue|Sentry|_cache\b/);
    // The only log line names the status and the refusal, never the reply.
    expect(block.match(/console\.\w+\(/g)).toEqual(['console.warn(']);
    expect(block).toContain("console.warn('teacher-cards failed:', got.status, error);");
  });
});

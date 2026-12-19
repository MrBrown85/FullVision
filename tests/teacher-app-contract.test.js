/**
 * The server keeps every call the teacher iPhone app makes (docs/plans/swift-teacher-app-plan.md, Decided First,
 * point 3). An app on a phone is not updated when the web deploys, so a call it uses may only gain optional
 * arguments, and its answer only new fields. This test holds a web pull request to that:
 *
 *   - docs/api/teacher-app.json (the committed contract) is made again from the phone page and the database
 *     types, and must be the same file: so a call the phone page starts to use is added to the contract;
 *   - every call in the contract is still in types/database.d.ts, with its arguments and answer unchanged,
 *     apart from new optional arguments and new fields in an answer.
 *
 * What a call that answers `Json` holds cannot be told from the types, so nothing is checked inside it.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { buildContract, contractText, OUT } from '../scripts/build-teacher-contract.mjs';
import { problems } from '../scripts/teacher-contract-check.mjs';
import { readCalls } from '../scripts/teacher-contract-types.mjs';

const ROOT = resolve(import.meta.dirname, '..');
const dts = readFileSync(resolve(ROOT, 'types/database.d.ts'), 'utf8');
const committed = readFileSync(resolve(ROOT, OUT), 'utf8');

const namesIn = contract => Object.keys(contract.paths).map(p => p.replace(/^\/rpc\//, ''));
const check = (contract, types) => problems(contract, readCalls(types, namesIn(contract)));

describe('the teacher app contract', () => {
  it('is the file the phone page and the database types make today', async () => {
    const now = await contractText(ROOT);
    expect(
      now === committed,
      'docs/api/teacher-app.json is out of date: run node scripts/build-teacher-contract.mjs',
    ).toBe(true);
  });

  it('is still honoured by the database types', () => {
    expect(check(JSON.parse(committed), dts).join('\n')).toBe('');
  });
});

/* The checker itself, on a tiny made-up set of types. */
const types = (args, returns = 'Json') => `
export type Database = {
  public: {
    Tables: {
      [_ in never]: never
    }
    Functions: {
      other_call: { Args: { p_id: string }; Returns: Json }
      grade_it: {
        Args: {
${args}
        }
        Returns: ${returns}
      }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      unused: { a: string }
    }
  }
}
`;
const BASE_ARGS = '          p_id: string\n          p_level: number\n          p_note?: string';
const BASE_RETURNS = '{\n          id: string\n          note: string | null\n        }[]';
const contractOf = text => buildContract({ calls: ['grade_it'], storage: [] }, text);

describe('the contract check', () => {
  const contract = contractOf(types(BASE_ARGS, BASE_RETURNS));
  const run = text => check(contract, text);

  it('passes types that have not changed', () => {
    expect(run(types(BASE_ARGS, BASE_RETURNS))).toEqual([]);
  });

  it('passes a new optional argument and a new field in the answer', () => {
    const more = `${BASE_ARGS}\n          p_extra?: boolean`;
    const field = '{\n          id: string\n          note: string | null\n          extra: number\n        }[]';
    expect(run(types(more, field))).toEqual([]);
  });

  it('catches a removed argument, and says an installed app calls the call', () => {
    const found = run(types('          p_id: string\n          p_level: number', BASE_RETURNS));
    expect(found).toHaveLength(1);
    expect(found[0]).toMatch(
      /^Call grade_it: the argument p_note was removed or renamed\. An installed teacher app calls it/,
    );
    expect(found[0]).toMatch(/new call beside the old one/);
  });

  it('catches a new argument that is not optional', () => {
    const found = run(types(`${BASE_ARGS}\n          p_must: string`, BASE_RETURNS));
    expect(found.join('\n')).toMatch(/gained the argument p_must, which is not optional/);
  });

  it('catches an argument that changed type, or went from optional to required', () => {
    expect(run(types(BASE_ARGS.replace('p_level: number', 'p_level: string'), BASE_RETURNS)).join('\n')).toMatch(
      /argument p_level changed type/,
    );
    expect(run(types(BASE_ARGS.replace('p_note?', 'p_note'), BASE_RETURNS)).join('\n')).toMatch(
      /p_note used to be optional and is now required/,
    );
  });

  it('catches a field taken out of the answer, or one that can now be null', () => {
    expect(run(types(BASE_ARGS, '{\n          id: string\n        }[]')).join('\n')).toMatch(
      /lost the field \[\]\.note/,
    );
    expect(
      run(types(BASE_ARGS, '{\n          id: string | null\n          note: string | null\n        }[]')).join('\n'),
    ).toMatch(/\[\]\.id can now be null/);
  });

  it('catches a call that is gone', () => {
    const gone = types(BASE_ARGS, BASE_RETURNS).replace('grade_it:', 'grade_it_v2:');
    expect(run(gone).join('\n')).toMatch(/^Call grade_it: it is gone from the database types/);
  });
});

/**
 * A points score is out of the student's own total when they have one (score.out_of; DECISIONS 2026-12-05, "A
 * Quiz's Grade Math"; calc.ts pointsPossibleFor and studentPointsReading), so a teacher screen must not show one
 * student's points against the piece's total (`maxPoints`, or calc.ts `pieceTotal`) alone. This guard lists every read of
 * it in the phone page and in the shared files that draw a report or a file for a teacher, by count. Each is a fallback
 * after `cell.outOf`. A new read, or a new file with one, fails here: show a student's points through
 * studentPointsReading, formatPointsOutOf (with the cell's outOf) or pointsPossibleFor, then add the file to this list
 * with why it may read the piece's total.
 */
import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync } from 'fs';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

/** file → how many times it may read the piece's total: each time after the student's own (`cell.outOf || …`). */
const PIECE_TOTAL = {
  'shared/report-blocks.ts': 1,
  'shared/all-my-data.ts': 1,
  'shared/grade-report.ts': 1,
};
const PHONE = readdirSync(resolve(ROOT, 'teacher-mobile'))
  .filter(f => /\.(js|ts)$/.test(f) && !f.endsWith('.d.ts'))
  .map(f => 'teacher-mobile/' + f);

/** Comments may name it. */
const readsIn = code =>
  (code.replace(/\/\*[\s\S]*?\*\//g, '').match(/^(?!\s*\/\/).*$/gm) || [])
    .join('\n')
    .match(/\bmaxPoints\b|\bpieceTotal\(/g) || [];

describe('a teacher screen reads the piece’s total only where it may', () => {
  it('reads it no more than the list allows', () => {
    // The phone's files are read, whatever they are written in.
    expect(PHONE).toContain('teacher-mobile/tab-grade.ts');
    const found = [...PHONE, ...Object.keys(PIECE_TOTAL)]
      .map(f => [f, readsIn(readFileSync(resolve(ROOT, f), 'utf-8')).length])
      .filter(([f, n]) => n > (PIECE_TOTAL[f] || 0));
    expect(found.map(([f, n]) => `${f}: ${n} reads, ${PIECE_TOTAL[f] || 0} allowed`)).toEqual([]);
    expect(readsIn('// maxPoints\nconst most = cell.outOf || pieceTotal(a) || a.maxPoints;')).toHaveLength(2);
  });
});

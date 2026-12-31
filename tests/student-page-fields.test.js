/**
 * What a student's page can also be told (S4-M1,
 * migrations/2026111103_student_page_fields.sql). The SQL itself is tested on
 * a local Postgres (migrations/local-test/student_page_fields.py), which CI
 * does not run. These are the two places where that SQL repeats something
 * the app owns, checked here so they cannot drift apart unnoticed:
 *
 * 1. The Core Competency names it sends are CORE_COMPETENCIES' labels, in
 *    the same order (shared/constants.ts).
 * 2. category_percent says what calc.js does. "Tests count 40% of your
 *    grade" is the category's weight in a class that shows a %; 0 for a
 *    category that weighs 0; nothing in a Proficiency class, for a DIBELS
 *    benchmark, or for work with no category.
 */
import './setup.js';
import './helpers/page-names.js';
import { readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { beforeEach, describe, expect, it } from 'vitest';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const SQL = readFileSync(resolve(ROOT, 'migrations/2026111103_student_page_fields.sql'), 'utf-8');

describe('S4-M1: the Core Competency names the page is sent', () => {
  it('are the labels in shared/constants.ts, in its order', () => {
    const list = SQL.split("'core_competencies', coalesce((")[1].split('as cc(ord, id, name)')[0];
    const rows = [...list.matchAll(/\((\d+), '(\w+)',\s+'([^']+)'\)/g)].map(m => [Number(m[1]), m[2], m[3]]);
    expect(rows.map(r => r[0])).toEqual([1, 2, 3, 4, 5, 6, 7]);
    expect(rows.map(r => [r[1], r[2]])).toEqual(CORE_COMPETENCIES.map(c => [c.id, c.label]));
  });

  it('are the seven codes the database accepts on an assessment', () => {
    const allowed = readFileSync(resolve(ROOT, 'migrations/20261027_assessment_core_competencies.sql'), 'utf-8')
      .split('check (core_competency_ids <@ array[')[1]
      .split(']')[0];
    expect([...allowed.matchAll(/'(\w+)'/g)].map(m => m[1])).toEqual(CORE_COMPETENCIES.map(c => c.id));
  });
});

describe('S4-M1: category_percent says what calc.js does', () => {
  beforeEach(() => localStorage.clear());

  it('the SQL holds the same four branches, in this order', () => {
    const rule = SQL.split("'category_percent', case")[1].split('end,')[0].replace(/\s+/g, ' ').trim();
    expect(rule).toBe(
      "when a.score_mode = 'dibels' then null when k.weight = 0 then 0 " +
        "when _course.grading_system in ('letter', 'both') and _weights = 100 then k.weight",
    );
  });
});

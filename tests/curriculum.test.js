/**
 * curriculum: the tests that were tests/curriculum-*.test.js, one describe
 * block per former file, named after it. Each block keeps its own setup
 * and hooks. Merged 2026-11-11 to cut the file count (CI time).
 */
import { appSource } from './helpers/app-source.js';
import './setup.js';
import { readFileSync } from 'fs';
import { describe, expect, it } from 'vitest';
import { buildBank, buildComment, buildCore, buildProficiency } from '../scripts/build-curriculum-bank.mjs';
import { dirname, resolve } from 'path';
import { fileURLToPath } from 'url';

/* A bank file's data: the JSON its one const holds (appSource takes out the export word). */
const shippedBank = file => JSON.parse(appSource(file).match(/^const \w+ = (.*);$/m)[1]);

describe('curriculum-bank-build', () => {
  /**
   * curriculum_by_course.json is built from data/ by
   * scripts/build-curriculum-bank.mjs and never edited by hand: it must equal
   * a fresh build (curriculum bank stage 6). curriculum-labels.test.js checks
   * curriculum_data.js matches it.
   */

  describe('the app bank', () => {
    it('is a fresh build of data/bc-curriculum-*.json', () => {
      const { bank, missing } = buildBank();
      expect(JSON.parse(readFileSync('curriculum_by_course.json', 'utf-8'))).toEqual(bank);
      expect(missing).toEqual([]);
    });

    it('ships the comment phrases as a fresh build of data/bc-curriculum-comment.json', () => {
      const shipped = shippedBank('shared/bank-comment.js');
      expect(shipped).toEqual(buildComment());
      expect(Object.keys(shipped.ids)).toHaveLength(5243);
    });

    it('ships the Core Competencies as a fresh build of data/bc-core-competencies.json', () => {
      const shipped = shippedBank('shared/bank-core-competencies.js');
      expect(shipped).toEqual(buildCore());
      expect(Object.keys(shipped).sort()).toEqual(['COL', 'COM', 'CRT', 'CT', 'PAR', 'PPI', 'SAR']);
      // The first sentence, word for word.
      const core = JSON.parse(readFileSync('data/bc-core-competencies.json', 'utf-8'));
      expect(core.COL.description[0].startsWith(shipped.COL.description)).toBe(true);
      expect(shipped.COL.description.endsWith('.')).toBe(true);
    });

    it('ships the level descriptors as a fresh build of data/bc-curriculum-proficiency.json', () => {
      const shipped = shippedBank('shared/bank-proficiency.js');
      expect(shipped).toEqual(buildProficiency());
      expect(Object.keys(shipped.ids)).toHaveLength(5243);
      // Each set is Emerging, Developing, Proficient, Extending, in that order.
      const prof = JSON.parse(readFileSync('data/bc-curriculum-proficiency.json', 'utf-8'));
      const id = 'bc.ss10.cc.1';
      expect(shipped.levels[shipped.ids[id]]).toEqual([
        prof[id].levels.emerging,
        prof[id].levels.developing,
        prof[id].levels.proficient,
        prof[id].levels.extending,
      ]);
    });

    it('holds every Ministry course for grades 8–12 and no dropped one', () => {
      const bank = JSON.parse(readFileSync('curriculum_by_course.json', 'utf-8'));
      expect(Object.keys(bank)).toHaveLength(238);
      ['HUM8', 'ELA10', 'BIO12', 'PHE11', 'PHE12', 'CLE11', 'BCFP11', 'INDS11', 'PHYG11', 'WPM12'].forEach(k =>
        expect(bank[k], k).toBeUndefined(),
      );
    });
  });
});

describe('curriculum-crosswalk', () => {
  /**
   * Re-link with the crosswalk from the old bank (curriculum_crosswalk.json;
   * curriculum bank stage 4, PR 6). An older class's competencies pair with
   * the rebuilt bank's replacements under "Replaced in the Curriculum", Keep
   * Mine by default: one for one updates in place, one for several adds the
   * several in their Ministry folder and moves the old one in with its scores.
   */

  const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
  const CROSSWALK = JSON.parse(readFileSync(resolve(root, 'curriculum_crosswalk.json'), 'utf-8'));
  const SOURCE = JSON.parse(readFileSync(resolve(root, 'data/bc-curriculum-source.json'), 'utf-8'));
  const CID = 'e0000000-0000-4000-8000-0000000c2055';

  describe('the crosswalk file', () => {
    var ids = {};
    Object.keys(SOURCE)
      .filter(k => k[0] !== '_')
      .forEach(k => SOURCE[k].categories.forEach(c => c.competencies.forEach(x => (ids[x.id] = true))));

    it('points only at competencies in the rebuilt bank', () => {
      var missing = [];
      Object.keys(CROSSWALK.pairs).forEach(k =>
        CROSSWALK.pairs[k].forEach(r => r.to.forEach(id => ids[id] || missing.push(k + ' ' + r.code + ' → ' + id))),
      );
      expect(missing).toEqual([]);
    });

    it('lists each old competency once', () => {
      var seen = {};
      var twice = [];
      Object.keys(CROSSWALK.pairs).forEach(k =>
        CROSSWALK.pairs[k].forEach(r => {
          var key = k + '|' + r.code + '|' + r.raw;
          if (seen[key]) twice.push(key);
          seen[key] = true;
        }),
      );
      expect(twice).toEqual([]);
    });

    it('gives every dropped course successors that are in the bank, and HUM8 is settled', () => {
      var dropped = Object.keys(CROSSWALK.courses).filter(k => CROSSWALK.courses[k].dropped);
      expect(dropped.sort()).toEqual(
        ['BCFP11', 'BIO12', 'CLE11', 'ELA10', 'HUM8', 'INDS11', 'PHE11', 'PHE12', 'PHYG11', 'WPM12'].sort(),
      );
      dropped.forEach(k => {
        expect(CROSSWALK.courses[k].successors.length).toBeGreaterThan(0);
        CROSSWALK.courses[k].successors.forEach(s => expect(SOURCE[s]).toBeTruthy());
      });
      expect(CROSSWALK.courses.HUM8).toMatchObject({ decided: true, successors: ['ELA8', 'SS8'] });
    });
  });
});

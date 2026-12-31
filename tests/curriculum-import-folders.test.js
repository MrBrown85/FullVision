/**
 * The curriculum importer (buildLearningMapFromTags) on the rebuilt bank:
 * Ministry headings become folders, each competency is named from its own
 * short_label, the order is the Ministry's, the bank id is kept, and a
 * combined class never shows the same folder name or code twice. The old
 * bank's shape imports as before. Curriculum bank stage 4, PR 3.
 */
import './setup.js';
import './helpers/page-names.js';
import { afterEach, describe, expect, it } from 'vitest';
import { newBankIndex } from './helpers/bc-bank-fixture.js';

function build(keys, options) {
  CURRICULUM_INDEX = newBankIndex(keys);
  return buildLearningMapFromTags(keys, options);
}

afterEach(() => {
  CURRICULUM_INDEX = null;
});

describe('one course: Drafting 10', () => {
  it('makes no empty folder when every competency in it is unticked', () => {
    var all = build(['DRAFT10']);
    var testing = all.sections.filter(s => /^TS/.test(s.tags[0].code)).map(s => s.tags[0].bank_id);
    var map = build(['DRAFT10'], { skip: testing });
    expect(map.competencyGroups.map(g => g.name)).not.toContain('Testing');
  });

  it('starts with Folders Count as One on', () => {
    CURRICULUM_INDEX = newBankIndex(['DRAFT10']);
    expect(curriculumGradingDefaults(['DRAFT10'])).toEqual({ foldersCountAsOne: true, coursesCountEqually: false });
  });
});

describe('combined: courses that share folder names and codes', () => {
  it('never repeats a code across any same-grade, same-subject pair of courses', () => {
    var all = JSON.parse(
      require('fs').readFileSync(require('path').resolve(__dirname, '../data/bc-curriculum-source.json'), 'utf-8'),
    );
    var keys = Object.keys(all).filter(k => k[0] !== '_');
    var bad = [];
    var long = [];
    keys.forEach((a, i) => {
      keys.slice(i + 1).forEach(b => {
        if (all[a].grade !== all[b].grade || all[a].subject !== all[b].subject) return;
        var map = build([a, b]);
        var codes = map.sections.map(s => s.tags[0].code);
        if (new Set(codes).size !== codes.length) bad.push(a + '+' + b);
        if (codes.some(c => c.length > 6)) long.push(a + '+' + b);
      });
    });
    expect(bad).toEqual([]);
    expect(long).toEqual([]);
  }, 60000);
});

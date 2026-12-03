/**
 * Cancel on the box a teacher opens from "+ Sentence" on an empty required
 * line. The cancel called _focusGap, which an earlier rebuild of Write
 * Comments deleted, so it threw a ReferenceError after the box closed. It
 * now puts the focus back on the button that opened the box.
 */
import './setup.js';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const RQ = ReportQuestionnaire;
const CID = 'course-own-gap-cancel';
const PRI = { id: 'stu-pri', firstName: 'Priya', lastName: 'Nandi', pronouns: 'she/her' };

let hadDoc, oldDoc, asked;
beforeAll(() => {
  hadDoc = 'document' in globalThis;
  oldDoc = globalThis.document;
  asked = [];
  globalThis.document = {
    getElementById: () => null,
    querySelector: sel => {
      asked.push(sel);
      return null;
    },
    querySelectorAll: () => [],
    body: { classList: { add() {}, remove() {} } },
  };
});
afterAll(() => {
  if (hadDoc) globalThis.document = oldDoc;
  else delete globalThis.document;
  delete COURSES[CID];
});

function seed() {
  COURSES[CID] = { id: CID, name: 'History 12', gradingSystem: 'letter', gradeLevel: '12' };
  _cache.students[CID] = [Object.assign({}, PRI)];
  _cache.learningMaps[CID] = {
    sections: [{ id: 'sec0', name: 'Evidence', shortName: 'Evidence', tags: [{ id: 't0', label: 'Evidence' }] }],
  };
  _cache.categories[CID] = [];
  _cache.assessments[CID] = [];
  _cache.scores[CID] = { [PRI.id]: [] };
  _cache.statuses[CID] = {};
  _cache.overrides[CID] = {};
  _cache.courseConfigs[CID] = {};
  _cache.observations[CID] = {};
  _cache.reflections[CID] = {};
  _cache.termRatings[CID] = {};
  _cache.reportConfig[CID] = null;
  clearProfCache();
}

describe('Cancel on an own-sentence box opened from an empty line', () => {
  it('closes without an error and focuses the button that opened it', () => {
    seed();
    RQ.configure({ activeCourse: CID, renderReports: () => {} });
    RQ.tqStudentIndex = 0;
    RQ.renderTermQuestionnaire(CID);
    RQ.tqSentences('ownPart', { dataset: { gap: '0', step: 'plan' } });
    asked.length = 0;
    expect(() => RQ.tqSentences('ownCancel', { dataset: {} })).not.toThrow();
    expect(asked).toContain('.qn-line-choose[data-do="ownPart"][data-step="plan"]');
  });
});

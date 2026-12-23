/**
 * Class Settings › Competencies, deleting a subject: the server erases its competencies and every score on them, the
 * ones removed from the class earlier too, so the question says how many go (Colin's brief, 2026-12-23).
 */
import './setup.js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const CID = 'e0000000-0000-4000-8000-0000000de1e7';
const section = (id, subject) => ({ id, subject, name: id, tags: [{ id: 't-' + id, label: id }] });
const score = (assessmentId, tagId, value) => ({ assessmentId, tagId, score: value });

let asked;
let listRemoved;
const remove = async subid => {
  DashClassManager.handleAction('cmDeleteSubject', { dataset: { subid } });
  await vi.waitFor(() => expect(listRemoved).toHaveBeenCalled());
  await new Promise(r => setTimeout(r));
};

beforeEach(() => {
  localStorage.clear();
  clearProfCache();
  saveCourses({ [CID]: { id: CID, name: 'Humanities 8' } });
  _cache.learningMaps = {};
  saveLearningMap(CID, {
    subjects: ['English', 'Socials', 'Empty'].map(name => ({ id: name, name })),
    sections: [section('Read', 'English'), section('Write', 'English'), section('Map', 'Socials')],
    _customized: true,
    _version: 1,
    _flatVersion: 2,
  });
  _cache.assessments[CID] = [{ id: 'a1' }, { id: 'a2' }, { id: 'quiz', scoreMode: 'points' }];
  _cache.scores[CID] = {
    s1: [score('a1', 't-Read', 3), score('a2', 't-Write', 2), score('a1', 't-Map', 4), score('quiz', 't-Read', 9)],
    s2: [score('a1', 't-Read', 1), score('a2', 't-Write', 0)],
  };
  asked = [];
  vi.stubGlobal('showConfirm', (title, message, ok, style, go) => asked.push({ message, go }));
  listRemoved = vi.spyOn(window.v2, 'listRemovedSections').mockResolvedValue({ data: null, error: null });
  DashClassManager.configure({ activeCourse: CID, onRender() {}, onCourseChange() {} });
  DashClassManager.openClassManager('competencies');
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  DashClassManager.resetState();
});

describe('Delete Subject', () => {
  it('says how many competencies, scores and students go, and that it is for good', async () => {
    removeCompetencies(CID, ['Write']);
    await remove('English');
    expect(asked[0].message).toBe(
      'This deletes English and its 2 competencies (1 removed from the class earlier), with 3 scores for 2 students. ' +
        'Comments, set levels, goals and reflections on them go too. This can’t be undone.',
    );
    expect(getLearningMap(CID).subjects).toHaveLength(3);
    asked[0].go();
    expect(getLearningMap(CID).subjects.map(s => s.id)).toEqual(['Socials', 'Empty']);
    expect(getLearningMap(CID).sections.map(s => s.id)).toEqual(['Map']);
    expect(getRemovedSections(CID)).toEqual([]);
  });

  it('counts a competency removed on another device, and gives no number when the class is not all here', async () => {
    const away = { id: 'Old', name: 'Old', subject_id: 'Empty', removed_at: '2026-12-01', tags: [{ id: 't-Map' }] };
    listRemoved.mockResolvedValue({ data: [away], error: null });
    await remove('Empty');
    expect(asked[0].message).toContain(
      'its 1 competency (1 removed from the class earlier), with 1 score for 1 student.',
    );
    listRemoved.mockResolvedValue({ data: null, error: { message: 'offline' } });
    await remove('Socials');
    expect(asked[1].message).toContain('Socials and its 1 competency, and every score on them.');
  });

  it('counts withdrawn students’ scores, and gives no number when theirs are only on the server', async () => {
    const gone = records => (_cache.withdrawn[CID] = [{ student: { id: 's3' }, records }]);
    gone({ scores: [score('a1', 't-Map', 2)] });
    await remove('Socials');
    expect(asked[0].message).toContain('its 1 competency, with 2 scores for 2 students.');
    gone(undefined);
    await remove('Socials');
    expect(asked[1].message).toContain('its 1 competency, and every score on them.');
    delete _cache.withdrawn[CID];
  });

  it('asks nothing about a subject that holds nothing', async () => {
    await remove('Empty');
    expect(asked).toEqual([]);
    expect(getLearningMap(CID).subjects.map(s => s.id)).toEqual(['English', 'Socials']);
  });
});

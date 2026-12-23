import { expect, it } from 'vitest';
import { toAssessmentId, toClassId, toCompetencyId, toFolderId, toStudentId } from '../../../data-api/ids.ts';
import { NO_FILTERS } from '../model/filters.ts';
import { isFor, linkedFilters } from '../model/link.ts';

const classId = toClassId('eng');
const [reading, writing] = [toCompetencyId('reading'), toCompetencyId('writing')];
const has = {
  folders: [{ id: toFolderId('literacy'), name: 'Literacy', competencies: [{ id: reading, name: 'Reading' }] }],
  loose: [{ id: writing, name: 'Writing' }],
};
const link = { course: 'eng', students: 's1,,gone', assessments: 'quiz,lab', section: 'reading' };

it('opens on the students, the work and the competency a link names (A2 A10)', () => {
  const students = [toStudentId('s1'), toStudentId('gone')];
  const assessments = [toAssessmentId('quiz'), toAssessmentId('lab')];
  expect(linkedFilters(link, classId, has)).toEqual({ ...NO_FILTERS, students, assessments, competencies: [reading] });
  expect(linkedFilters({ course: null, students: null, assessments: null, section: 'writing' }, classId, has)).toEqual({
    ...NO_FILTERS,
    competencies: [writing],
  });
});

it('leaves out a competency the class does not have, and a link to another class (A2)', () => {
  expect(linkedFilters({ course: 'eng', students: null, assessments: null, section: 'art' }, classId, has)).toEqual(
    NO_FILTERS,
  );
  expect(linkedFilters({ ...link, course: 'sci' }, classId, has)).toEqual(NO_FILTERS);
  expect([isFor(link, classId), isFor({ ...link, course: null }, classId)]).toEqual([true, true]);
});

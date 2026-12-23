import { expect, it } from 'vitest';
import type { ClassFigures } from '../../../data-api/figures.ts';
import { toClassId } from '../../../data-api/ids.ts';
import { exportFile } from '../model/exportFile.ts';
import { madeAssessment, madeStudent } from './made.ts';

const CLASS = toClassId('c1');
const xu = madeStudent('s1', { name: 'Kit Xu', firstName: 'Cy', lastName: 'Xu' });
const zed = madeStudent('s2', { firstName: 'Ann', lastName: 'Zed' });
const lab = madeAssessment('lab', { title: 'Lab', assigned: '2026-10-01' });
const quiz = madeAssessment('quiz', { title: 'The "Big" Quiz', assigned: '2026-10-05' });
const work = [
  lab,
  quiz,
  madeAssessment('talk', { title: 'Talk', assigned: '2026-10-05' }),
  madeAssessment('undated', { title: 'Undated' }),
];
const figures: ClassFigures = {
  className: 'Science 8',
  showsLetter: true,
  folders: ['Inquiry'],
  competencies: ['Planning'],
  students: {
    [xu.id]: {
      folders: ['75%'],
      competencies: ['70%'],
      overall: 'B 78%',
      finalPercent: '78%',
      letter: 'B (78%)',
      scores: { [lab.id]: '3.0', [quiz.id]: '8' },
    },
    [zed.id]: {
      folders: [''],
      competencies: [''],
      overall: '',
      finalPercent: '',
      letter: '',
      scores: { [lab.id]: 'NS' },
    },
  },
  averages: { [lab.id]: '3.0', [quiz.id]: '8' },
};
const door = (more: Partial<ClassFigures> = {}) => ({
  readStudents: () => [xu, zed],
  readAssessments: () => work,
  readFigures: () => ({ ...figures, ...more }),
});

it('has a row for each student and a Class Average, with the newest work first (M13 M14)', () => {
  expect(exportFile(CLASS, door())).toEqual({
    name: 'Science 8_scores.csv',
    text: [
      '"Student","Inquiry (Group Avg)","Planning","Overall","Final %","Grade","The ""Big"" Quiz (2026-10-05)","Talk (2026-10-05)","Lab (2026-10-01)","Undated ()"',
      '"Cy Xu","75%","70%","B 78%","78%","B (78%)","8","","3.0",""',
      '"Ann Zed","","","","","","","","NS",""',
      '"Class Average","","","","","","8","","3.0",""',
    ].join('\n'),
  });
});

it('has no letter column in a class without letter grades', () => {
  const [head, first, , foot] = exportFile(CLASS, door({ showsLetter: false })).text.split('\n');
  expect(head).toContain('"Final %","The ');
  expect(first).toContain('"78%","8"');
  expect(foot).toBe('"Class Average","","","","","8","","3.0",""');
});

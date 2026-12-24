/* One student in a class small enough to work out by hand, for the rebuilt Student page's tests. Two categories, Tests 60%
   and Labs 40%; two competencies in the folder Inquiry and one, Safety, in none. Today is 2026-11-09. */
import { clearClass, seedClass } from './pin-save-paths.js';

export const CID = 'student-class';
export const ANA = 'ana';
const line = id => ({ id, code: id, label: `I can ${id}` });
const LEVELS = { 4: '', 3: '', 2: '', 1: '' };
const SIX = [
  ['Unacceptable', 1, 0],
  ['Inadequate', 1, 1],
  ['Barely Adequate', 2, 0],
  ['Competent', 3, 0],
  ['Proficient', 3, 1],
  ['Superior', 4, 0],
].map(([name, level, mod], at) => ({ k: at + 1, name, level, mod }));
const work = (id, date, categoryId, more) => ({ id, title: id, date, categoryId, tagIds: [], isDraft: false, ...more });
const points = { scoreMode: 'points', maxPoints: 20 };
const levels = { scoreMode: 'proficiency' };
const score = (assessmentId, tagId, given, date, more) => ({
  id: `${assessmentId}-${tagId}`,
  assessmentId,
  tagId,
  score: given,
  mod: 0,
  type: 'summative',
  date,
  ...more,
});

export function seedStudentClass(gradingSystem, config = {}) {
  clearClass(CID);
  localStorage.clear();
  seedClass(CID, {
    students: [
      { id: ANA, firstName: 'Ana', lastName: 'Adams' },
      { id: 'ben', firstName: 'Ben', lastName: 'Blake' },
    ],
    categories: [
      { id: 'tests', name: 'Tests', weight: 60, displayOrder: 0 },
      { id: 'labs', name: 'Labs', weight: 40, displayOrder: 1 },
    ],
    learningMaps: {
      _customized: true,
      subjects: [{ id: 'SCI', name: 'Science' }],
      competencyGroups: [{ id: 'inquiry', name: 'Inquiry', sortOrder: 0 }],
      sections: [
        { id: 'secA', subject: 'SCI', name: 'Questioning', groupId: 'inquiry', tags: [line('ask')] },
        { id: 'secB', subject: 'SCI', name: 'Planning', groupId: 'inquiry', tags: [line('plan')] },
        { id: 'secC', subject: 'SCI', name: 'Safety', tags: [] },
      ],
    },
    rubrics: [
      {
        id: 'six',
        name: 'Lab',
        scale: SIX,
        criteria: [
          { id: 'cA', name: 'Asks', tagIds: ['ask'], levels: LEVELS, weight: 1 },
          { id: 'cB', name: 'Plans', tagIds: ['plan'], levels: LEVELS, weight: 1 },
        ],
      },
    ],
    assessments: [
      work('quiz', '2026-09-14', 'tests', { ...points, evidenceType: 'quiz' }),
      work('lab', '2026-10-12', 'labs', { ...levels, rubricId: 'six', tagIds: ['ask', 'plan'], evidenceType: 'lab' }),
      work('skill', '2026-11-03', 'labs', { ...levels, tagIds: ['ask', 'plan'], evidenceType: 'performance' }),
      work('essay', '2026-10-20', 'tests', points),
      work('trip', '2026-10-26', 'tests', points),
      work('draft', '2026-11-02', 'tests', { ...points, isDraft: true }),
      work('ahead', '2026-12-01', 'tests', points),
    ],
    scores: {
      [ANA]: [
        score('quiz', 'overall', 16, '2026-09-14'),
        score('lab', 'ask', 3, '2026-10-12', { mod: 1, critNote: 'Ask why, too' }),
        score('lab', 'plan', 2, '2026-10-12'),
        score('skill', 'ask', 2, '2026-11-03'),
        score('skill', 'plan', 2, '2026-11-03'),
        score('trip', 'overall', 5, '2026-10-26', { note: 'Kept back: trip' }),
        score('essay', 'overall', 12, '2026-10-20', { note: 'Kept back: essay' }),
        score('draft', 'overall', 0, '2026-11-02'),
      ],
      ben: [score('quiz', 'overall', 10, '2026-09-14')],
    },
    courseConfigs: { student_page_enabled: true, return_grades: 'on_return', ...config },
    observations: {
      [ANA]: [
        {
          id: 'note',
          text: 'Kept back: note',
          dims: ['concern'],
          sentiment: 'concern',
          created: '2026-10-05T18:00:00Z',
        },
      ],
    },
    statuses: { [`${ANA}:essay`]: 'NS', [`${ANA}:trip`]: 'EXC' },
  });
  COURSES[CID].gradingSystem = gradingSystem;
  clearProfCache();
}

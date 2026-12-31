/**
 * A small class whose report can be worked out by hand, in the shape reported-class.js and reported-on-new-layer.js put in.
 * One student, Ana, one category, Labs, worth 100%, where each piece's percent is averaged, and levels worked out by the
 * Mean. A level is worth 25, 50, 75 or 100%.
 */
import { readReportCard } from '../../data-api/reportCard.ts';
import { readReportCard as readLiveCard } from '../../data-api/reportCard.ts';
import { openReported } from './reported-class.js';
import { openOnNewLayer, studentOn } from './reported-on-new-layer.js';

const TERMS = [
  { ordinal: 1, label: 'Term 1', starts_on: '2026-09-08', ends_on: '2026-11-27' },
  { ordinal: 2, label: 'Term 2', starts_on: '2026-11-30', ends_on: '2027-01-29' },
];
const LABS = { id: 'labs', name: 'Labs', weight: 100, calcMode: 'percent' };

const section = at => ({
  ...{ id: `s${at}`, subject: 'sub', name: `Section ${at}`, shortName: `Short ${at}`, groupId: null },
  tags: [{ id: `t${at}`, label: `Competency ${at}` }],
});

/** `work`: { id, date }, scored by level on the first competency unless it says. `marks`: Ana's, [piece, row, score, + or −,
 * what is written on it]. `competencies`: how many the class has. */
export const handMade = ({ style = 'proficiency', work, marks, config, competencies = 1, ...more }) => ({
  ...{ id: 'hand', statuses: {}, drafts: {}, byHand: {}, basis: {}, readings: {}, ticks: {}, rubrics: [] },
  categories: [LABS],
  course: { name: 'Made Up 10', gradingSystem: style, gradeLevel: '10', block: '' },
  config: { calcMethod: 'average', reportingTerms: TERMS, ...config },
  map: {
    subjects: [{ id: 'sub', name: 'Science' }],
    competencyGroups: [],
    sections: Array.from({ length: competencies }, (_, at) => section(at + 1)),
  },
  students: [{ id: 'x', firstName: 'Ana', preferred: '', lastName: 'Number', studentNumber: '' }],
  work: work.map(piece => ({
    ...{ title: `Lab ${piece.id}`, tagIds: ['t1'], categoryId: 'labs', scoreMode: 'proficiency', ...piece },
  })),
  marks: { x: marks },
  ...more,
});

/** Ana's report, read from each data layer: today's, and the one the live site has. */
export const LAYERS = [
  ['today’s data', async (kept, report, rubrics) => readReportCard(openReported(kept, rubrics), 'x', report)],
  [
    'the live site',
    async (kept, report, rubrics) => readLiveCard(await openOnNewLayer(kept, rubrics), studentOn('x'), report),
  ],
];

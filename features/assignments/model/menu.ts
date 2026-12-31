// A card's ⋯ menu: what it offers for a piece of work, in groups. The order and the words are today's,
// but for Move Up, Move Down and Move To… (Colin, 2026-12-23, Assignments 2).
import type { Scoring } from '../../../data-api/assessments.ts';
import { readReceivers } from '../../../data-api/addWork.ts';
import { readBlocks, readGivenTo, readRowLines } from '../../../data-api/blocks.ts';
import { kept } from '../../../data-api/changes.ts';
import { readAssignments } from '../../../data-api/classAssignments.ts';
import { readModules } from '../../../data-api/competencies.ts';
import { hasStudentWork } from '../../../data-api/drafts.ts';
import { hasQuiz, hidesChecklists, readLevelWords } from '../../../data-api/grading.ts';
import type { AssessmentId, ClassId } from '../../../data-api/ids.ts';
import type { Marking } from '../../../data-api/marking.ts';
import { readMarking } from '../../../data-api/marking.ts';
import { readPageSwitches } from '../../../data-api/pageSwitches.ts';
import { readOtherClasses } from '../../../data-api/otherClasses.ts';
import { readReturned } from '../../../data-api/returns.ts';
import { readWorkOffer } from '../../../data-api/workAsked.ts';
import { hasWorkWall } from '../../../data-api/workWall.ts';
import type { WorkAsked } from './asked.ts';
import { isCardOpen, UNGROUPED } from './asked.ts';
import { LABELS } from './labels.ts';

/** What a line does. `everyone:4` and `module:<id>` name what they are for. */
export type MenuDoes =
  | 'assign'
  | 'results'
  | 'print'
  | 'viewAs'
  | 'changeGroups'
  | 'workWall'
  | 'addWork'
  | 'byCompetencies'
  | 'byRubric'
  | 'checklists'
  | 'levelWords'
  | 'everyone'
  | 'edit'
  | 'duplicate'
  | 'copy'
  | 'moveUp'
  | 'moveDown'
  | 'moveTo'
  | 'unassign'
  | 'takeBack'
  | 'delete';

export interface MenuLine {
  readonly id: string;
  readonly does: MenuDoes;
  readonly name: string;
  /** What it does, under the pointer. */
  readonly tip?: string;
  /** Why it can't be chosen: it is grey. */
  readonly off?: string;
  /** The level it gives, for its colour. */
  readonly level?: number;
  /** It is red. */
  readonly isDanger?: true;
  /** The list it opens beside it, in groups. */
  readonly lines?: readonly (readonly MenuLine[])[];
}

type Groups = readonly (readonly MenuLine[])[];

const line = (does: MenuDoes, name: string, more: Partial<MenuLine> = {}): MenuLine => ({
  id: does,
  does,
  name,
  ...more,
});

function printName(scoring: Scoring): string {
  if (scoring === 'dibels') return LABELS.printClassSheet;
  return scoring === 'levels' ? LABELS.printRubrics : LABELS.printScores;
}

/** What its Print item prints. The words are today's. */
function printTip(classId: ClassId, assessmentId: AssessmentId, scoring: Scoring): string {
  if (scoring === 'dibels') return 'Print this window’s scores for the class';
  if (scoring !== 'levels') return `Print each student’s ${scoring === 'complete' ? 'mark' : 'score'} and feedback`;
  const marking = readMarking(classId, assessmentId);
  if (marking?.kind !== 'competencies') return 'Print a graded rubric for each student';
  return `Print a graded ${marking.takesComments ? 'tag' : 'general'} rubric for each student`;
}

/** Its rows are split between a group and each student, so a level on a competency could reach both at once. */
export const isSplit = kept((classId: ClassId, assessmentId: AssessmentId): boolean => {
  const rows = readMarking(classId, assessmentId)?.rows ?? [];
  return readBlocks(classId, assessmentId).some(block =>
    rows.some(({ id }) => readRowLines(classId, assessmentId, block, id) !== null),
  );
});

function rubricLines(marking: Marking | null, isByCompetency: boolean, mayChange: boolean): readonly MenuLine[] {
  if (!marking || marking.kind === 'competencies') return [];
  const way = isByCompetency ? line('byRubric', LABELS.byRubric) : line('byCompetencies', LABELS.byCompetencies);
  const ways = mayChange ? [way] : [];
  if (isByCompetency) return ways;
  if (marking.kind === 'advanced')
    return [...ways, line('checklists', hidesChecklists() ? LABELS.showChecklists : LABELS.hideChecklists)];
  const isShown = readLevelWords() === 'show';
  return marking.kind === 'standard'
    ? [...ways, line('levelWords', isShown ? LABELS.hideWords : LABELS.showWords)]
    : ways;
}

function moveLines(classId: ClassId, assessmentId: AssessmentId, isNarrowed: boolean): readonly MenuLine[] {
  const all = readAssignments(classId);
  const modules = readModules(classId);
  const own = all.find(({ id }) => id === assessmentId);
  const folderOf = (moduleId: string | null | undefined): string =>
    modules.find(({ id }) => id === moduleId)?.id ?? UNGROUPED;
  const beside = all.filter(({ moduleId }) => folderOf(moduleId) === folderOf(own?.moduleId));
  const at = beside.findIndex(({ id }) => id === assessmentId);
  const to = [...modules, { id: UNGROUPED, name: LABELS.ungrouped }].filter(({ id }) => id !== folderOf(own?.moduleId));
  return [
    ...(at > 0 && !isNarrowed ? [line('moveUp', LABELS.moveUp)] : []),
    ...(at < beside.length - 1 && !isNarrowed ? [line('moveDown', LABELS.moveDown)] : []),
    ...(modules.length
      ? [
          line('moveTo', LABELS.moveTo, {
            lines: [to.map(({ id, name }) => ({ id: `module:${id}`, does: 'moveTo' as const, name }))],
          }),
        ]
      : []),
  ];
}

/** Who a moved card goes beside, or null when it is at that end of its folder. */
export function besideOf(classId: ClassId, assessmentId: AssessmentId, by: -1 | 1): AssessmentId | null {
  const all = readAssignments(classId);
  const own = all.find(({ id }) => id === assessmentId);
  const beside = all.filter(({ moduleId }) => moduleId === own?.moduleId);
  return beside[beside.findIndex(({ id }) => id === assessmentId) + by]?.id ?? null;
}

/** A quiz is done alone. The wall is of everyone's work, so not while the cards are for one student. */
const togetherLines = (classId: ClassId, assessmentId: AssessmentId, isOne: boolean): readonly MenuLine[] => [
  ...(readWorkOffer(classId).hasOwnGroups && !hasQuiz(classId, assessmentId)
    ? [line('changeGroups', LABELS.changeGroups)]
    : []),
  ...(!isOne && hasWorkWall(classId, assessmentId) ? [line('workWall', LABELS.workWall)] : []),
];

/** The lines, in the groups a thin line parts. */
export function menuOf(classId: ClassId, assessmentId: AssessmentId, asked: WorkAsked, isNarrowed: boolean): Groups {
  const work = readAssignments(classId).find(({ id }) => id === assessmentId);
  if (!work) return [];
  const { isDraft, scoring } = work;
  const isOne = asked.student !== null;
  const marking = isDraft ? null : readMarking(classId, assessmentId);
  const isByCompetency = asked.byCompetency.includes(assessmentId) && !isSplit(classId, assessmentId);
  const mayFill = marking && !isOne && isCardOpen(asked, assessmentId);
  const returned = isDraft ? [] : readReturned(classId, assessmentId, readGivenTo(classId, assessmentId)).students;
  const off = hasStudentWork(classId, assessmentId) ? { off: LABELS.unassignOff } : {};
  return [
    [
      isDraft ? line('assign', LABELS.assign) : line('results', LABELS.classResults),
      line('print', printName(scoring), { tip: printTip(classId, assessmentId, scoring) }),
      ...(!isDraft && readPageSwitches(classId).isOn ? [line('viewAs', LABELS.viewAsStudent)] : []),
      ...(isDraft ? [] : togetherLines(classId, assessmentId, isOne)),
      ...(!isDraft && !isOne && readReceivers(classId, assessmentId)?.length ? [line('addWork', LABELS.addWork)] : []),
    ],
    rubricLines(marking, isByCompetency, !isSplit(classId, assessmentId)),
    mayFill
      ? [
          line('everyone', LABELS.setEveryone, {
            lines: [
              marking.levels.map(({ key, name, level }) => ({
                id: `everyone:${key}`,
                does: 'everyone' as const,
                name,
                level,
              })),
            ],
          }),
        ]
      : [],
    [
      line('edit', LABELS.editAssessment),
      line('duplicate', LABELS.duplicate),
      ...(readOtherClasses(classId).length ? [line('copy', LABELS.copyToClass)] : []),
      ...moveLines(classId, assessmentId, isNarrowed),
      ...(isDraft ? [] : [line('unassign', LABELS.unassign, off)]),
      ...(returned.length ? [line('takeBack', LABELS.takeBack)] : []),
    ],
    [line('delete', LABELS.delete, { isDanger: true })],
  ].filter(group => group.length);
}

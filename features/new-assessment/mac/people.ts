// Who the work is for on the form: the students, their pairs and groups, and the teacher's other classes.
import { readClass } from '../../../data-api/classes.ts';
import type { ClassId, StudentId } from '../../../data-api/ids.ts';
import type { LinkedCopy } from '../../../data-api/linkedCopies.ts';
import { findLinked } from '../../../data-api/linkedCopies.ts';
import type { Student } from '../../../data-api/students.ts';
import { readStudents } from '../../../data-api/students.ts';
import { readWorkOffer } from '../../../data-api/workAsked.ts';
import { alreadyIn, classesFor, datesIn } from '../model/classes.ts';
import type { AssessmentForm } from '../model/form.ts';
import { countOf, LABELS } from '../model/labels.ts';
import { heldForm } from '../model/page.ts';
import { mostWords } from '../model/studentWork.ts';
import { chosenOf, chosenWords, listsOf, sizeWords, teamCards, WAYS } from '../model/together.ts';
import type { FormChoice } from './choices.ts';
import { teamsNow } from './teams.ts';

interface OtherClassShown {
  readonly id: ClassId;
  readonly name: string;
  readonly isOn: boolean;
  /** It has a copy already, and can't be ticked. */
  readonly hasIt: boolean;
}

interface ClassDays {
  readonly id: ClassId;
  readonly name: string;
  readonly assigned: string;
  readonly due: string;
}

export interface ClassesShown {
  readonly here: string;
  readonly others: readonly OtherClassShown[];
  /** "Already in Block B. Saving offers to update those copies too." */
  readonly already: string;
  readonly hasDates: boolean;
  readonly isPerClass: boolean;
  readonly dates: readonly ClassDays[];
}

interface PersonShown {
  readonly id: StudentId;
  readonly name: string;
  readonly initials: string;
  readonly colour: string;
  readonly isIn: boolean;
}

interface TeamShown {
  /** Its place. Null for Unassigned. */
  readonly at: number | null;
  readonly name: string;
  readonly count: string;
  readonly people: readonly PersonShown[];
}

interface TeamsShown {
  readonly title: string;
  /** Random Pairs, or Randomize. */
  readonly deals: string;
  readonly isByHand: boolean;
  /** "Maya L. moved to Group 2.", which can be taken back. */
  readonly said: string;
  /** Null for pairs. */
  readonly groupCount: number | null;
  readonly sizes: string;
  /** What to press, while there are none. '' once there are. */
  readonly hint: string;
  readonly teams: readonly TeamShown[];
}

/** Students make their own pairs or groups. */
interface OwnTeams {
  readonly name: string;
  readonly isOn: boolean;
  readonly needsPermission: boolean;
  /** "Up To 3". '' for pairs. */
  readonly most: string;
  readonly isLeast: boolean;
}

export interface StudentsShown {
  /** "All 28 Students" */
  readonly button: string;
  readonly names: string;
  /** "12 of 28 chosen" */
  readonly count: string;
  readonly people: readonly PersonShown[];
  readonly way: string;
  readonly ways: readonly FormChoice[];
  readonly ownTeams: OwnTeams | null;
  readonly teams: TeamsShown | null;
}

/** The classes that have a copy of the work being changed, once they are found. */
let copies: { readonly id: string; readonly found: readonly LinkedCopy[] } = { id: '', found: [] };

/** Looks for them, as the form opens. */
export async function findFormCopies(): Promise<void> {
  const form = heldForm()?.form;
  if (!form?.editing) return;
  const { id } = form.editing;
  copies = { id, found: await findLinked(form.classId, id) };
}

export function classesOf({ classId, draft, editing }: AssessmentForm): ClassesShown | null {
  const others = classesFor(classId);
  if (!others.length) return null;
  const { ticked, isPerClass } = draft.classes;
  const found = copies.id === editing?.id ? copies.found : [];
  const hasIt = (id: ClassId) => found.some(copy => copy.classId === id);
  return {
    here: readClass(classId)?.name ?? '',
    others: others.map(({ id, name }) => ({ id, name, isOn: ticked.includes(id) && !hasIt(id), hasIt: hasIt(id) })),
    already: alreadyIn(found.map(({ className }) => className)),
    hasDates: ticked.length > 0,
    isPerClass,
    dates: isPerClass
      ? others.filter(({ id }) => ticked.includes(id)).map(({ id, name }) => ({ id, name, ...datesIn(draft, id) }))
      : [],
  };
}

const personOf =
  (leftOut: readonly StudentId[]) =>
  ({ id, name, initials, colour }: Student): PersonShown => ({
    id,
    name,
    initials,
    colour,
    isIn: !leftOut.includes(id),
  });

function teamsOf({ draft }: AssessmentForm, students: readonly Student[]): TeamsShown | null {
  const { together } = draft;
  if (together.way === 'individual') return null;
  const isPairs = together.way === 'pair';
  const { isByHand, said } = teamsNow(together);
  const hasTeams = listsOf(together).length > 0;
  return {
    title: isPairs ? LABELS.pairStudents : LABELS.groupStudents,
    deals: isPairs ? LABELS.randomPairs : LABELS.randomize,
    isByHand,
    said,
    groupCount: isPairs ? null : together.groupCount,
    sizes: isPairs ? '' : sizeWords(together, chosenOf(students, together).length),
    hint: hasTeams ? '' : isPairs ? LABELS.startPairs : LABELS.startGroups,
    teams: hasTeams
      ? teamCards(together, students).map(({ at, name, students: own }) => ({
          at,
          name,
          count: countOf(own.length, 'student'),
          people: own.map(personOf(together.leftOut)),
        }))
      : [],
  };
}

function ownTeamsOf({ classId, draft }: AssessmentForm): OwnTeams | null {
  const { isOffered, hasOwnGroups } = readWorkOffer(classId);
  const { work, together } = draft;
  if (!isOffered || !hasOwnGroups || !work.takes) return null;
  return {
    name: together.way === 'pair' ? LABELS.ownPairs : LABELS.ownGroups,
    isOn: work.ownGroups !== 'no',
    needsPermission: work.ownGroups === 'ok',
    most: together.way === 'group' ? mostWords(work) : '',
    isLeast: work.ownMost === null,
  };
}

export function studentsOf(form: AssessmentForm): StudentsShown {
  const { together } = form.draft;
  const students = readStudents(form.classId, 'lastName');
  return {
    ...chosenWords(students, together),
    people: students.map(personOf(together.leftOut)),
    way: together.way,
    ways: WAYS.map(({ id, name }) => ({ id, name })),
    ownTeams: ownTeamsOf(form),
    teams: teamsOf(form, students),
  };
}

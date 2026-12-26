// What each box and press on the form does, by its name. What is typed or picked comes as text: a day, an id, a number.
import type { AssessmentId, ClassId } from '../../../data-api/ids.ts';
import {
  assessmentIdNow,
  toAssessmentId,
  toCategoryId,
  toClassId,
  toCompetencyId,
  toModuleId,
  toStudentId,
} from '../../../data-api/ids.ts';
import type { FilesRead } from '../../../data-api/handouts.ts';
import { holdPdf, readFiles } from '../../../data-api/handouts.ts';
import type { PickedFile } from '../../../data-api/pickedFiles.ts';
import { fileFrom, pagesFrom } from '../../../data-api/pickedFiles.ts';
import { quizStartsOnPoints } from '../../../data-api/quizMaking.ts';
import { quizOnForm } from '../../../data-api/quizOnForm.ts';
import { readRubrics } from '../../../data-api/newAssessment.ts';
import { readStudents } from '../../../data-api/students.ts';
import type { HandInAsked, WorkKind } from '../../../data-api/workAsked.ts';
import { KINDS, readWorkOffer } from '../../../data-api/workAsked.ts';
import type { ClassesDraft } from '../model/classes.ts';
import { withDates, withTicked } from '../model/classes.ts';
import type { AssessmentDraft } from '../model/draft.ts';
import { withAssigned } from '../model/draft.ts';
import { eachTicks } from '../model/each.ts';
import { factorStepped, factorTyped } from '../model/factor.ts';
import { openEdit, openForm } from '../model/form.ts';
import type { HandoutsDraft } from '../model/handouts.ts';
import { linkProblem, withLink } from '../model/handouts.ts';
import { kindAdded } from '../model/kinds.ts';
import { LABELS } from '../model/labels.ts';
import { changeHeld, dropForm, heldForm, holdForm } from '../model/page.ts';
import { startedFrom } from '../model/past.ts';
import { newBlank } from '../model/rubricChosen.ts';
import {
  withClose,
  withKind,
  withMinutesStep,
  withMinutesTyped,
  withMostStep,
  withMostTyped,
} from '../model/studentWork.ts';
import { withLeftOut } from '../model/together.ts';
import type { FormShown } from './form.ts';
import { readFormShown } from './form.ts';
import { quizOpened } from './quizOn.ts';
import { sayHandouts } from './work.ts';

/** What the form is opened for. Each part is '' for none. */
export interface FormAsked {
  readonly classId: ClassId;
  /** The work to change. */
  readonly edit: string;
  readonly rubric: string;
  readonly competencies: readonly string[];
  readonly assigned: string;
  readonly due: string;
  /** New Quiz. */
  readonly isQuiz: boolean;
}

const startsQuiz = (classId: ClassId) => ({
  quizScoring: quizStartsOnPoints(classId) ? ('points' as const) : ('competencies' as const),
});

/** Null for work that is no longer in the class. A new one opens on a blank rubric. */
export function formOpened(asked: FormAsked): FormShown | null {
  const { classId, edit, rubric, competencies, assigned, due, isQuiz } = asked;
  const rubricId = readRubrics(classId).find(({ id }) => id === rubric)?.id ?? null;
  const link = {
    rubricId,
    competencyIds: competencies.map(toCompetencyId),
    assigned,
    due,
    ...(isQuiz && startsQuiz(classId)),
  };
  const work: AssessmentId | null = edit ? assessmentIdNow(toAssessmentId(edit)) : null;
  const form = work ? openEdit(classId, work) : openForm(classId, link);
  if (!form) return null;
  holdForm(form);
  quizOpened(form);
  sayHandouts('');
  return readFormShown();
}

export function formDropped(): void {
  quizOnForm().drop();
  dropForm();
}

type Changes = Partial<AssessmentDraft>;
type Does = (draft: AssessmentDraft, text: string, classId: ClassId) => Changes;

const onWork =
  (change: (work: HandInAsked, text: string, classId: ClassId) => HandInAsked): Does =>
  (draft, text, classId) => ({ work: change(draft.work, text, classId) });
const onHandouts =
  (change: (handouts: HandoutsDraft, text: string) => HandoutsDraft): Does =>
  ({ handouts }, text) => ({ handouts: change(handouts, text) });
const onClasses =
  (change: (classes: ClassesDraft, text: string) => ClassesDraft): Does =>
  ({ classes }, text) => ({ classes: change(classes, text) });

const step = (text: string): -1 | 1 => (text === '-1' ? -1 : 1);
const isOn = (text: string): boolean => text === 'on';
const without = <T>(list: readonly T[], one: T): readonly T[] => list.filter(each => each !== one);

const NAMES = [
  'title',
  'description',
  'category',
  'module',
  'kind',
  'addKind',
  'assigned',
  'due',
  'points',
  'factor',
  'factorLeft',
  'factorStep',
  'showsFactored',
  'competencies',
  'removeCompetency',
  'core',
  'each',
  'way',
  'student',
  'everyone',
  'nobody',
  'toClass',
  'perClass',
  'assignedThere',
  'dueThere',
  'takes',
  'workKind',
  'minutesStep',
  'minutes',
  'minutesEach',
  'takesLate',
  'close',
  'showsFeedback',
  'ownGroups',
  'ownPermission',
  'ownMostStep',
  'ownMost',
  'removeHandout',
  'openLink',
  'closeLink',
  'linkAddress',
  'linkName',
] as const;
export type FormDoes = (typeof NAMES)[number];
type Part = Partial<Readonly<Record<FormDoes, Does>>>;

const ABOUT: Part = {
  title: (_, title) => ({ title }),
  description: (_, description) => ({ description }),
  category: (_, id) => ({ categoryId: id ? toCategoryId(id) : null }),
  module: (_, id) => ({ moduleId: id ? toModuleId(id) : null }),
  kind: (_, kind) => ({ kind }),
  addKind: ({ kind }, typed, classId) => ({ kind: kindAdded(classId, typed, kind) ?? kind }),
  assigned: (draft, day) => withAssigned(draft, day, heldForm()?.form.editing === null),
  due: (_, due) => ({ due }),
  points: (_, points) => ({ points }),
  factor: (draft, text) => factorTyped(text, draft),
  factorLeft: () => ({ factorTyped: null }),
  factorStep: (draft, text) => factorStepped(draft, step(text)),
  showsFactored: (_, text) => ({ showsFactored: isOn(text) }),
  /** Its ids, a comma between them. */
  competencies: (_, ids) => ({ competencyIds: ids.split(',').filter(Boolean).map(toCompetencyId) }),
  removeCompetency: ({ competencyIds }, id) => ({ competencyIds: competencyIds.filter(each => each !== id) }),
  core: ({ core }, code) => ({ core: core.includes(code) ? without(core, code) : [...core, code] }),
  each: ({ each }, id) => {
    const form = heldForm()?.form;
    const tick = form && eachTicks(form, form.draft.blank?.now ?? null).find(one => one.id === id);
    if (!tick) return {};
    const rest = Object.fromEntries(Object.entries(each).filter(([row]) => row !== id));
    return { each: tick.isOn === tick.was ? { ...rest, [id]: !tick.isOn } : rest };
  },
};

const PEOPLE: Part = {
  way: ({ together }, text) => {
    const way = (['individual', 'pair', 'group'] as const).find(each => each === text) ?? together.way;
    return { together: { ...together, way } };
  },
  student: ({ together }, text) => {
    const id = toStudentId(text);
    const { leftOut } = together;
    return { together: withLeftOut(together, leftOut.includes(id) ? without(leftOut, id) : [...leftOut, id]) };
  },
  everyone: ({ together }) => ({ together: withLeftOut(together, []) }),
  nobody: ({ together }, _, classId) => ({
    together: withLeftOut(
      together,
      readStudents(classId, 'lastName').map(({ id }) => id),
    ),
  }),
  toClass: onClasses((classes, id) => withTicked(classes, toClassId(id))),
  perClass: onClasses((classes, text) => ({ ...classes, isPerClass: isOn(text) })),
  /** The class, then its day. */
  assignedThere: (draft, text) => ({ classes: withDates(draft, classIn(text), { assigned: dayIn(text) }) }),
  dueThere: (draft, text) => ({ classes: withDates(draft, classIn(text), { due: dayIn(text) }) }),
};

const classIn = (text: string): ClassId => toClassId(text.split('|')[0]);
const dayIn = (text: string): string => text.split('|')[1] ?? '';
const kindOf = (text: string): WorkKind => KINDS.find(kind => kind === text) ?? 'photos';

const WORK: Part = {
  takes: onWork((work, text) => ({ ...work, takes: isOn(text) })),
  workKind: onWork((work, text, classId) => withKind(work, kindOf(text), readWorkOffer(classId))),
  minutesStep: onWork((work, text) => withMinutesStep(work, step(text))),
  minutes: onWork(withMinutesTyped),
  minutesEach: onWork((work, text) => ({ ...work, isEach: isOn(text) })),
  takesLate: onWork((work, text) => ({ ...work, takesLate: isOn(text) })),
  close: onWork(withClose),
  showsFeedback: onWork((work, text) => ({ ...work, showsFeedback: isOn(text) })),
  ownGroups: onWork((work, text) => ({ ...work, ownGroups: isOn(text) ? 'ok' : 'no' })),
  ownPermission: onWork((work, text) => ({ ...work, ownGroups: isOn(text) ? 'ok' : 'yes' })),
  ownMostStep: onWork((work, text) => withMostStep(work, step(text))),
  ownMost: onWork(withMostTyped),
};

const HANDOUTS: Part = {
  removeHandout: onHandouts((handouts, key) => ({ ...handouts, list: handouts.list.filter(one => one.key !== key) })),
  openLink: onHandouts(handouts => ({ ...handouts, link: { address: '', name: '' } })),
  closeLink: onHandouts(handouts => ({ ...handouts, link: null })),
  linkAddress: onHandouts((handouts, address) => ({ ...handouts, link: { name: '', ...handouts.link, address } })),
  linkName: onHandouts((handouts, name) => ({ ...handouts, link: { address: '', ...handouts.link, name } })),
};

const DOES: Part = { ...ABOUT, ...PEOPLE, ...WORK, ...HANDOUTS };

export function formDid(does: FormDoes, text: string): FormShown | null {
  const classId = heldForm()?.form.classId;
  const act = DOES[does];
  if (classId && act) changeHeld(draft => act(draft, text, classId));
  if (does === 'closeLink') sayHandouts('');
  return readFormShown();
}

/** Add Link: an address that isn't one stays, and says why. */
export function formLinkAdded(): FormShown | null {
  const handouts = heldForm()?.form.draft.handouts;
  const problem = handouts ? linkProblem(handouts) : '';
  sayHandouts(problem);
  if (!problem) changeHeld(draft => ({ handouts: withLink(draft.handouts) }));
  return readFormShown();
}

/** A PDF is made into pages by the app, and any other file is read here. */
async function read(files: readonly PickedFile[]): Promise<FilesRead> {
  const others = files.filter(({ pages, problem }) => !pages.length && !problem);
  const found = await readFiles(others.map(fileFrom));
  const pdfs = files.filter(({ pages }) => pages.length > 0).map(file => holdPdf(fileFrom(file), pagesFrom(file)));
  const problems = files.flatMap(({ name, problem }) => (problem ? `${name}: ${problem}` : []));
  return { handouts: [...found.handouts, ...pdfs], words: [found.words, ...problems].filter(Boolean).join(' ') };
}

/** Files picked for Handouts and Links. The form goes on while they are read. */
export function formFilesReading(count: number): FormShown | null {
  changeHeld(({ handouts }) => ({ handouts: { ...handouts, isReading: true } }));
  sayHandouts(count > 1 ? LABELS.readingFiles : LABELS.readingFile);
  return readFormShown();
}

export async function formFilesRead(files: readonly PickedFile[]): Promise<FormShown | null> {
  const found = await read(files).catch((error: unknown) => {
    reportError(error);
    return { handouts: [], words: '' };
  });
  changeHeld(({ handouts }) => ({
    handouts: { ...handouts, isReading: false, list: [...handouts.list, ...found.handouts] },
  }));
  sayHandouts(found.words);
  return readFormShown();
}

export function formStartedFrom(from: ClassId, id: AssessmentId): FormShown | null {
  const form = heldForm()?.form;
  if (form) changeHeld(() => startedFrom(form, from, id));
  return readFormShown();
}

/** Blank Rubric opened, or the one made here opened again. */
export function formBlankOpened(): FormShown | null {
  changeHeld(({ blank, made, rubricId }) => {
    if (blank) return {};
    const again = made?.rubric.id === rubricId ? made?.rubric : null;
    return { blank: again ? { start: again, now: again } : newBlank() };
  });
  return readFormShown();
}

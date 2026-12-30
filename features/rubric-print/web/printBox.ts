// Print Rubrics for the Mac app, which draws the box itself: what the box says and offers, what each choice does, and the
// sheets as the web's own (RubricSheet.tsx), drawn once to HTML for its web view.
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server.edge';
import { fileNameFrom } from '../../../data-api/fileName.ts';
import type { AssessmentId, ChangeId, ClassId, StudentId } from '../../../data-api/ids.ts';
import { toAssessmentId, toStudentId } from '../../../data-api/ids.ts';
import type { Printable } from '../../../data-api/printable.ts';
import {
  canPrint,
  keepRubricPrinting,
  readKeptRubricPrinting,
  readPrintable,
  readPrintableRubric,
  readPrintedWork,
} from '../../../data-api/printable.ts';
import { readUnconfirmed } from '../../../data-api/returns.ts';
import type { PrintedStudent } from '../../../data-api/rubricPrints.ts';
import { markPrinted, readDraftsLeftOut, readPrints, returnLeftOut } from '../../../data-api/rubricPrints.ts';
import type { Sheet } from '../../../data-api/rubricSheets.ts';
import { readBlankRubric, readBlankSheet, readSheets } from '../../../data-api/rubricSheets.ts';
import type { TalkButton } from '../../../data-api/talk.ts';
import { startTalk, yesOrCancel } from '../../../data-api/talk.ts';
import type { Part, PrintAsked, RubricChoices } from '../model/choices.ts';
import {
  anyPrinted,
  chooseWho,
  chooseWork,
  chosenStudents,
  copiesOf,
  firstChoices,
  mayBePrinted,
  NAMES,
  partsOf,
  pickStudent,
  SIZE_NAMES,
  SIZES,
  whoChoices,
  whoChosen,
} from '../model/choices.ts';
import { LABELS } from '../model/labels.ts';
import {
  draftsTitle,
  fileParts,
  footWords,
  markedWords,
  printButton,
  printedWords,
  standWords,
} from '../model/words.ts';
import { confirmReturns } from './confirmReturns.ts';
import { SheetPaper } from './RubricSheet.tsx';

const PARTS = ['description', 'overall', 'feedback', 'criterionComments', 'codes', 'checks', 'nextSteps'] as const;

/** What the teacher chose, as plain words. */
interface RubricWanted {
  readonly assessmentId: AssessmentId | null;
  readonly isBlank: boolean;
  readonly copies: number;
  readonly who: string;
  readonly picked: readonly StudentId[];
  readonly size: string;
  readonly ownSize: string;
  readonly name: string;
  readonly included: readonly string[];
}

interface RubricOffer {
  readonly id: string;
  readonly name: string;
}

interface RubricPart {
  readonly id: string;
  readonly name: string;
  readonly isOn: boolean;
}

interface RubricPickLine {
  readonly id: StudentId;
  readonly name: string;
  /** "printed Oct 30" */
  readonly stands: string;
  readonly isPicked: boolean;
  readonly canUnmark: boolean;
}

interface RubricBox {
  readonly title: string;
  readonly about: string;
  readonly isRubric: boolean;
  /** Completed and Blank, or Blank alone. None for scores. */
  readonly kinds: readonly RubricOffer[];
  /** The work it is printed for, where there is more than one. */
  readonly works: readonly RubricOffer[];
  readonly whos: readonly RubricOffer[];
  readonly who: string;
  /** Pick Students' own list. */
  readonly picks: readonly RubricPickLine[];
  readonly names: readonly RubricOffer[];
  readonly sizes: readonly RubricOffer[];
  readonly parts: readonly RubricPart[];
  /** Who was printed already, and when. '' for nobody. */
  readonly printed: string;
  /** How many sheets, and pages, and the pages themselves. */
  readonly count: number;
  readonly pages: number;
  readonly html: string;
  /** "Print 3 Pages" */
  readonly print: string;
  readonly file: string;
}

const wantedOf = ({ include, ...choices }: RubricChoices): RubricWanted => ({
  ...choices,
  included: PARTS.filter(part => include[part]),
});

function choicesOf({ included, ...wanted }: RubricWanted): RubricChoices {
  const isOn = (part: Part) => included.includes(part);
  const sizeOf = (id: string) => SIZE_NAMES.find(size => size.id === id)?.id ?? 'full';
  return {
    ...wanted,
    who: (['unprinted', 'changed', 'scored', 'all', 'pick'] as const).find(who => who === wanted.who) ?? 'all',
    size: sizeOf(wanted.size),
    ownSize: sizeOf(wanted.ownSize),
    name: NAMES.find(({ id }) => id === wanted.name)?.id ?? 'preferred',
    include: {
      description: isOn('description'),
      overall: isOn('overall'),
      feedback: isOn('feedback'),
      criterionComments: isOn('criterionComments'),
      codes: isOn('codes'),
      checks: isOn('checks'),
      nextSteps: isOn('nextSteps'),
    },
  };
}

const printableFor = (classId: ClassId, asked: PrintAsked, id: AssessmentId | null): Printable | null =>
  id ? readPrintable(classId, id) : asked.rubricId && readPrintableRubric(classId, asked.rubricId);

function usesOf(classId: ClassId, asked: PrintAsked) {
  const rubricId = asked.rubricId ?? printableFor(classId, asked, asked.assessmentId)?.rubricId ?? null;
  return rubricId && !asked.onlyBlank ? readPrintedWork(classId, rubricId) : [];
}

const studentsOf = (classId: ClassId, id: AssessmentId | null): readonly PrintedStudent[] =>
  id ? readPrints(classId, id) : [];

/** Null until the class's drafts and returned grades have loaded: until then what would print isn't known. */
export const openRubricBox = (classId: ClassId, asked: PrintAsked): RubricWanted | null =>
  canPrint(classId)
    ? wantedOf(firstChoices(asked, readKeptRubricPrinting(), usesOf(classId, asked), id => studentsOf(classId, id)))
    : null;

function sheetsOf(classId: ClassId, asked: PrintAsked, choices: RubricChoices): readonly Sheet[] {
  const { assessmentId, isBlank, copies, name } = choices;
  if (!isBlank) {
    const ids = chosenStudents(choices, studentsOf(classId, assessmentId)).map(({ id }) => id);
    return assessmentId ? readSheets(classId, assessmentId, ids, name) : [];
  }
  const blank = assessmentId
    ? readBlankSheet(classId, assessmentId)
    : asked.rubricId && readBlankRubric(classId, asked.rubricId);
  return blank ? Array.from({ length: copies }, () => blank) : [];
}

/** Every page of paper, its margins with it, one after another. */
function htmlOf(sheets: readonly Sheet[], { size, include }: RubricChoices): { html: string; pages: number } {
  const { perPage, text } = SIZES[size];
  const count = Math.ceil(sheets.length / perPage);
  const [width, height] = size === 'half' ? ['11in', '8.5in'] : ['8.5in', '11in'];
  const paper = { width, height, padding: '0.25in', overflow: 'hidden', breakAfter: 'page' } as const;
  const pages = Array.from({ length: count }, (_, at) =>
    createElement(
      'div',
      { key: at, style: paper, 'data-paper': true },
      createElement(SheetPaper, { sheets: sheets.slice(at * perPage, (at + 1) * perPage), size, text, include }),
    ),
  );
  return { html: renderToStaticMarkup(createElement('div', { lang: 'en' }, pages)), pages: count };
}

const plain = ({ id, name }: RubricOffer): RubricOffer => ({ id, name });

function studentsIn(choices: RubricChoices, students: readonly PrintedStudent[], one: StudentId | null) {
  const who = whoChosen(choices, one);
  const isAnyPrinted = anyPrinted(students);
  return {
    whos: whoChoices(students, choices.picked, one).map(plain),
    who,
    picks:
      who === 'pick'
        ? students.map(student => ({
            id: student.id,
            name: student.name,
            stands: standWords(student, isAnyPrinted),
            isPicked: choices.picked.includes(student.id),
            canUnmark: student.stands === 'printed' || student.stands === 'changed',
          }))
        : [],
  };
}

/** Null for what is gone, or prints a sheet of its own. */
export function readRubricBox(classId: ClassId, asked: PrintAsked, wanted: RubricWanted): RubricBox | null {
  const choices = choicesOf(wanted);
  const { assessmentId, isBlank } = choices;
  const printable = printableFor(classId, asked, assessmentId);
  if (!printable) return null;
  const isRubric = printable.kind === 'rubric';
  const students = studentsOf(classId, assessmentId);
  const sheets = sheetsOf(classId, asked, choices);
  const uses = usesOf(classId, asked);
  const { html, pages } = htmlOf(sheets, choices);
  const kinds = [
    { id: 'completed', name: LABELS.completed },
    { id: 'blank', name: LABELS.blank },
  ];
  return {
    title: isRubric ? LABELS.printRubrics : LABELS.printScores,
    about: printable.about,
    isRubric,
    kinds: isRubric ? kinds.slice(assessmentId ? 0 : 1) : [],
    works:
      isRubric && !isBlank && uses.length > 1
        ? uses.map(({ id, title, date }) => ({ id, name: date ? `${title} · ${date}` : title }))
        : [],
    ...studentsIn(choices, isBlank ? [] : students, asked.studentId),
    names: NAMES.map(plain),
    sizes: SIZE_NAMES.map(plain),
    parts: partsOf(printable, isBlank).map(({ id, name }) => ({ id, name, isOn: choices.include[id] })),
    printed: isRubric && !isBlank ? printedWords(students) : '',
    count: sheets.length,
    pages,
    html,
    print: printButton(pages),
    file: fileNameFrom(fileParts(classId, printable, sheets, isBlank)),
  };
}

const RUBRIC_DOES = ['blank', 'work', 'copies', 'who', 'pick', 'name', 'size', 'part'] as const;
type RubricBoxDoes = (typeof RUBRIC_DOES)[number];

function changed(classId: ClassId, asked: PrintAsked, choices: RubricChoices, does: RubricBoxDoes, text: string) {
  const { include } = choices;
  if (does === 'blank') return { ...choices, isBlank: text === 'blank' };
  if (does === 'work') return chooseWork(choices, toAssessmentId(text), studentsOf(classId, toAssessmentId(text)));
  if (does === 'copies') return { ...choices, copies: copiesOf(Number(text)) };
  if (does === 'pick') return pickStudent(choices, toStudentId(text), !choices.picked.some(id => id === text));
  if (does === 'name') return { ...choices, name: NAMES.find(({ id }) => id === text)?.id ?? choices.name };
  if (does === 'who') {
    const who = whoChoices(studentsOf(classId, choices.assessmentId), [], asked.studentId).find(
      ({ id }) => id === text,
    );
    return who ? chooseWho(choices, who.id, asked.studentId) : choices;
  }
  if (does === 'size') {
    const size = SIZE_NAMES.find(({ id }) => id === text)?.id ?? choices.size;
    return { ...choices, size, ownSize: size };
  }
  const part = PARTS.find(id => id === text);
  return part ? { ...choices, include: { ...include, [part]: !include[part] } } : choices;
}

/** What a choice does to the rest, and it is kept for next time. */
export function rubricBoxDid(
  classId: ClassId,
  asked: PrintAsked,
  wanted: RubricWanted,
  does: RubricBoxDoes,
  text: string,
): RubricWanted {
  const to = changed(classId, asked, choicesOf(wanted), does, text);
  keepRubricPrinting({ size: to.ownSize, name: to.name, include: to.include });
  return wantedOf(to);
}

/** The line at the foot, once the sheets are measured: how far the text shrank, and how many still don't fit. */
export function rubricBoxFoot(
  classId: ClassId,
  asked: PrintAsked,
  wanted: RubricWanted,
  scale: number,
  cutOff: number,
): string {
  const kind = printableFor(classId, asked, wanted.assessmentId)?.kind ?? 'rubric';
  return footWords(sheetsOf(classId, asked, choicesOf(wanted)).length, wanted.isBlank, kind, { scale, cutOff });
}

const DRAFT_ANSWERS: readonly TalkButton[] = [
  { id: 'cancel', name: LABELS.cancel, look: 'cancel' },
  { id: 'without', name: LABELS.printWithout, look: 'plain' },
  { id: 'return', name: LABELS.returnFirst, look: 'plain' },
];

/** In a class that holds grades, Print asks first about any draft it would leave out, and waits for the server where a
 * Return of one it would print is still on its way. Ends with "print", "failed" when they
 * couldn't be returned, or ''. With no answer from the server it asks before it prints. */
export const rubricPrintAsked = (classId: ClassId, wanted: RubricWanted): string =>
  startTalk(async talk => {
    const choices = choicesOf(wanted);
    const { assessmentId, isBlank } = choices;
    if (!assessmentId || isBlank) return 'print';
    const ids = mayBePrinted(choices, studentsOf(classId, assessmentId));
    const drafts = readDraftsLeftOut(classId, assessmentId, ids);
    const before = readUnconfirmed(classId, assessmentId, ids);
    if (drafts) {
      const { button } = await talk.ask({
        title: draftsTitle(drafts),
        message: `${readPrintable(classId, assessmentId)?.title ?? ''}\n${drafts.who}\n${LABELS.whyDrafts}`,
        parts: [],
        buttons: DRAFT_ANSWERS,
      });
      if (button !== 'return' && button !== 'without') return '';
      if (button === 'return' && !returnLeftOut(classId, assessmentId, drafts)) return 'failed';
    }
    const returned = [...before, ...readUnconfirmed(classId, assessmentId, ids)];
    return confirmReturns(classId, assessmentId, { students: ids, returned }, async () => {
      const stale = await talk.ask(yesOrCancel(LABELS.printRubrics, LABELS.printAnyway, LABELS.print));
      return stale.button === 'yes';
    });
  });

interface RubricMarked {
  readonly words: string;
  readonly change: ChangeId;
}

/** Marks each scored student printed. Blank copies and score sheets mark nobody. */
export function rubricPrinted(classId: ClassId, wanted: RubricWanted): RubricMarked | null {
  const choices = choicesOf(wanted);
  const { assessmentId, isBlank } = choices;
  if (!assessmentId || isBlank || readPrintable(classId, assessmentId)?.kind !== 'rubric') return null;
  const ids = chosenStudents(choices, studentsOf(classId, assessmentId)).map(({ id }) => id);
  const marked = markPrinted(classId, assessmentId, ids);
  return marked && { words: markedWords(marked.count), change: marked.change };
}

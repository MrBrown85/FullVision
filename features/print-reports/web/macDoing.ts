// What the Mac app asks the pages of Print Reports for, by name (OnMac.tsx). Each takes and answers plain words.
import { fieldsOf, textOf } from '../../../data-api/check.ts';
import type { StudentId } from '../../../data-api/ids.ts';
import type { Student } from '../../../data-api/students.ts';
import { toStudentId } from '../../../data-api/ids.ts';
import type { FeedbackKey, PartKey } from '../model/partList.ts';
import { FEEDBACK, partKey } from '../model/partList.ts';
import type { Who } from '../model/printing.ts';
import { optionsOf } from '../model/setup.ts';
import { copyPages } from './copyPages.ts';
import { readChoosing } from './macState.ts';
import { panelActs, workActs } from './panelActs.ts';
import type { PageTools } from './usePageTools.tsx';
import type { PrintReportsPage } from './usePrintReports.ts';
import type { PrintedBefore, useWho } from './usePrinting.tsx';
import { pagesToPrint } from './usePrinting.tsx';
import type { RefObject } from 'react';

export type Doing = Readonly<Record<string, (...asked: readonly string[]) => unknown>>;

/** The Print box, once it is open: who was on screen, and when each was last printed. */
export interface BoxOpened extends PrintedBefore {
  readonly opened: Student | null;
}
export type BoxPrinting = ReturnType<typeof useWho> & { readonly paper: RefObject<HTMLDivElement | null> };

const feedbackKey = (key: string | undefined): FeedbackKey | null =>
  FEEDBACK.find(each => each.key === key)?.key ?? null;
const isOn = (value: string | undefined): boolean => value === 'true';

function beforeOf(text: string): PrintedBefore {
  const { before, last } = fieldsOf(JSON.parse(text));
  const marks = Object.entries(fieldsOf(before)).map(([id, mark]) => [toStudentId(id), textOf(mark)] as const);
  return { before: Object.fromEntries(marks), last: textOf(last) };
}

export function panelDoing(page: PrintReportsPage, say: (words: string) => void, tools: PageTools): Doing {
  const acts = panelActs(page, say);
  const partOf =
    (does: (key: PartKey, ...rest: readonly string[]) => void) =>
    (key?: string, ...rest: string[]) => {
      const part = partKey(key ?? '');
      if (part) does(part, ...rest);
    };
  const found = (key: string | undefined) => (key === 'feedback' ? key : partKey(key ?? ''));
  return {
    forStudent: to => page.setIsForStudent(isOn(to)),
    useClassSetting: () => acts.useClassSetting(),
    startFrom: id => acts.startFrom(id ?? ''),
    turnPart: partOf((key, to) => acts.turnPart(key, isOn(to))),
    turnFeedback: (key, to) => {
      const card = feedbackKey(key);
      if (card) acts.turnFeedback(card, isOn(to));
    },
    movePart: partOf((key, before) => acts.move(key, partKey(before ?? ''), false)),
    stepPart: partOf((key, by) => acts.step(key, by === '1' ? 1 : -1)),
    turnOption: partOf((key, option, to) => acts.choose(key, option ?? '', isOn(to))),
    /** One of a few, by the words its value has. */
    chooseOption: partOf((key, option, value) => {
      const now = optionNow(page, key, option ?? '', value ?? '');
      if (now !== undefined) acts.choose(key, option ?? '', now);
    }),
    typeOption: partOf((key, option, words) => acts.choose(key, option ?? '', words ?? '')),
    setLines: partOf((key, to) => acts.setLines(key, Number(to))),
    editWords: partOf(key => tools.editWords(key)),
    findPart: key => {
      const part = found(key);
      if (part) tools.find(part);
    },
    lightPart: key => tools.light(found(key)),
    ...workDoing(page, tools),
  };
}

const workDoing = (page: PrintReportsPage, tools: PageTools): Doing => ({
  chooseWork: () => tools.choose(),
  closeWork: () => tools.closeChoosing(),
  turnWork: (id, to) => {
    const now = readChoosing(page);
    const row = now?.work.find(each => each.id === id);
    if (now && row) workActs(page, now.student, now.card, now.work).turn(row, isOn(to));
  },
  turnAllWork: to => {
    const now = readChoosing(page);
    if (now) workActs(page, now.student, now.card, now.work).turnAll(isOn(to));
  },
});

/** The choice whose value reads as `words`. */
function optionNow({ setup, kind, scope }: PrintReportsPage, key: PartKey, option: string, words: string) {
  const found = optionsOf(setup, key, kind, scope).find(each => each.key === option);
  return found?.choices?.find(({ value }) => String(value) === words)?.value;
}

const WHO: readonly Who[] = ['one', 'all', 'changed'];

export function boxDoing(
  page: PrintReportsPage,
  printing: BoxPrinting,
  { mayPrint, setBox }: { readonly mayPrint: () => boolean; readonly setBox: (box: BoxOpened | null) => void },
): Doing {
  return {
    /** False, with its student and the question shown, while a comment isn't saved. */
    mayPrint: () => mayPrint() && page.picked.length > 0 && page.hasGrades,
    openBox: printedBefore => {
      const opened = page.view === 'one' ? page.shown : null;
      setBox({ opened, ...beforeOf(printedBefore ?? '{}') });
      printing.setWho(opened ? 'one' : 'all');
    },
    closeBox: () => setBox(null),
    setWho: who => printing.setWho(WHO.find(each => each === who) ?? 'all'),
    setFirstName: to => panelActs(page, () => {}).choose('header', 'name', isOn(to) ? 'first' : 'preferred'),
    /** One page of what would print, as it would. */
    picture: at => pictureOf(page, printing.students, Number(at)),
    pages: () => {
      const { inOrder } = page;
      const students = inOrder.filter(({ id }) => printing.students.some(each => each.id === id));
      const pages = pagesToPrint(page, students, printing.paper);
      return pages && JSON.stringify(pages);
    },
    /** The copy on screen, for the printer: each student's pages, which stand in a shadow of their own as they do here. */
    copyPages: () => {
      const paper = document.querySelector('[data-copy-paper]');
      const drawn = [...(paper?.querySelectorAll('*') ?? [])].flatMap(({ shadowRoot }) => shadowRoot?.innerHTML ?? []);
      return JSON.stringify(drawn);
    },
    /** Those who changed stay picked, to be handed out. */
    keepPicked: () => page.pick(printing.students.map(({ id }) => id)),
  };
}

/** '' past the last. */
function pictureOf({ filled }: PrintReportsPage, students: readonly { readonly id: StudentId }[], at: number): string {
  let from = 0;
  for (const { id } of students) {
    const of = filled.get(id);
    const side = document.querySelectorAll(`[data-paper-reports] [data-student="${id}"] article[data-paper]`)[
      at - from
    ];
    if (of && at - from < of.sides.length && side) {
      const alone = document.createElement('div');
      alone.append(side.cloneNode(true));
      return copyPages(alone);
    }
    from += of?.sides.length ?? 0;
  }
  return '';
}

// What the pages answer the Mac app with (mac/state.ts), from the same page the web draws.
import { readClassState } from '../../../data-api/classes.ts';
import { readReportCard } from '../../../data-api/reportCard.ts';
import type {
  ChoosingWork,
  EmptyPages,
  LinesShown,
  OptionShown,
  PanelShown,
  PartShown,
  PrintBoxShown,
  PrintPageState,
} from '../mac/state.ts';
import { badgeOf, sheetsLine } from '../model/fit.ts';
import { LABELS, WORDS } from '../model/labels.ts';
import { count, partNote, withoutComment } from '../model/panel.ts';
import type { Option, PartKey } from '../model/partList.ts';
import { FEEDBACK, PART_GROUPS, PARTS, SETUPS, wordedKey } from '../model/partList.ts';
import { picksName } from '../model/picking.ts';
import type { PrintWho, ToPrint, Who } from '../model/printing.ts';
import { printWords, warnings, whoChoices } from '../model/printing.ts';
import { workToChoose } from '../model/rows.ts';
import {
  canMove,
  changeCount,
  chosen,
  isChangedFor,
  linesOf,
  nameOf,
  optionsOf,
  partsOff,
  partsOn,
  setupName,
} from '../model/setup.ts';
import { zoomChoices, zoomName, zoomStep } from '../model/zoom.ts';
import { lineOf } from './PrintReports.tsx';
import type { PrintReportsPage } from './usePrintReports.ts';
import type { useZoom } from './useZoom.ts';

function optionShown({ setup }: PrintReportsPage, of: PartKey, option: Option): OptionShown {
  const { key, name, choices, kind } = option;
  return {
    key,
    name,
    kind: kind ?? (choices ? 'choice' : 'switch'),
    value: String(chosen(setup, of, key)),
    choices: (choices ?? []).map(choice => ({ id: String(choice.value), name: choice.name })),
  };
}

function linesShown({ setup }: PrintReportsPage, of: PartKey): LinesShown | null {
  const { lines } = PARTS[of];
  return lines ? { name: lines.name, now: linesOf(setup, of), least: lines.least, most: lines.most } : null;
}

function partShown(page: PrintReportsPage, of: PartKey, isOn: boolean): PartShown {
  const { setup, kind, shown, view, scope } = page;
  const student = view === 'one' ? shown : null;
  const isComment = of === 'teacher-narrative' && isOn;
  const isWorded = isOn && wordedKey(of) !== null;
  return {
    key: of,
    name: nameOf(of, kind),
    note: partNote(setup, of, kind, student, scope),
    without: isComment
      ? withoutComment(
          [...page.filled.values()].map(({ fit }) => fit),
          page.isWhole,
        )
      : '',
    changedFor: student && isChangedFor(setup, of, student.id) ? `Changed for ${student.shortName} only` : '',
    canTurn: of !== 'header',
    canMove: isOn && canMove(setup, of),
    options: isOn ? optionsOf(setup, of, kind, scope).map(option => optionShown(page, of, option)) : [],
    lines: isOn ? linesShown(page, of) : null,
    canChoose: isOn && of === 'assessments',
    editWords: isWorded ? (of === 'parent-response' ? LABELS.editWording : LABELS.editQuestions) : '',
  };
}

function panelShown(page: PrintReportsPage): PanelShown {
  const { setup, kind, scope, shown, view } = page;
  const student = view === 'one' ? shown : null;
  const own = student ? changeCount(setup, student.id) : 0;
  const [on, off] = [partsOn(setup, kind, scope), partsOff(setup, kind, scope)];
  const cards = FEEDBACK.filter(({ key }) => setup.feedback[key]).length;
  return {
    setup: setupName(setup),
    setups: SETUPS.map(({ id, name, about }) => ({ id, name, about })),
    isForStudent: scope !== null,
    studentName: student?.shortName ?? '',
    ownChanges: student && own ? `${count(own, 'change', 'changes')} for ${student.shortName} only` : '',
    on: on.map(key => partShown(page, key, true)),
    onCount: count(on.length, 'part', 'parts'),
    off: PART_GROUPS.map(group => ({
      group,
      parts: off.filter(key => PARTS[key].group === group).map(key => partShown(page, key, false)),
    })).filter(({ parts }) => parts.length > 0),
    offCount: off.length ? `${off.length} more` : 'None',
    feedback: FEEDBACK.map(({ key, name }) => ({ key, name, isOn: setup.feedback[key] })),
    feedbackCount: cards ? `${cards} on` : 'None',
  };
}

function emptyOf(page: PrintReportsPage): EmptyPages | null {
  const { classId, students, picked, filled, hasGrades } = page;
  // With nobody to lay out, the pages have no answer of their own.
  const state = students.length ? page.state : readClassState(classId);
  if (picked.length && filled.size && hasGrades) return null;
  const say = (title: string, hint = '', canTryAgain = false) => ({ title, hint, canTryAgain });
  if (students.length && !picked.length) return say(WORDS.nobody);
  if (state === 'failed') return say(LABELS.notLoaded, WORDS.notLoadedHint, true);
  if (state === 'coming') return say(WORDS.loading);
  return say(WORDS.noData, WORDS.noDataHint);
}

/** Choose Assessments, while it is open. */
export function readChoosing({ classId, shown, report, setup, scope }: PrintReportsPage) {
  const card = shown && readReportCard(classId, shown.id, report).card;
  return shown && card ? { student: shown, card, work: workToChoose(card, setup, shown.id, scope) } : null;
}

export function choosingShown(page: PrintReportsPage): ChoosingWork | null {
  const now = readChoosing(page);
  if (!now) return null;
  const { student, work } = now;
  const listed = work.filter(({ isListed }) => isListed).length;
  return {
    listed: `${listed} of ${work.length} listed for ${page.scope ? student.shortName : 'the class'}`,
    work: work.map(({ id, name, about, result, isMissing, isListed, heldOff }) => {
      const held = heldOff && `Left off for ${heldOff === 'class' ? 'the class' : `${student.shortName} only`}`;
      return {
        id,
        name,
        about: [about, held].filter(Boolean).join(' · '),
        result,
        isMissing,
        isListed,
        isHeld: held !== null,
      };
    }),
  };
}

export function boxShown(
  page: PrintReportsPage,
  whose: { readonly who: Who; readonly from: PrintWho; readonly students: readonly ToPrint[] },
): PrintBoxShown {
  const { who, from, students } = whose;
  const filled = students.flatMap(({ id }) => page.filled.get(id) ?? []);
  const pages = filled.reduce((sum, { sides }) => sum + sides.length, 0);
  const isCounting = !page.isWhole;
  const fits = new Map([...page.filled].map(([id, { fit }]) => [id, fit]));
  return {
    about: filled[0]?.report.feedback.about ?? '',
    who,
    choices: whoChoices(from),
    students: students.map(({ id }) => id),
    isFirstName: chosen(page.setup, 'header', 'name') === 'first',
    isCounting,
    line: isCounting
      ? WORDS.counting
      : `${sheetsLine(filled.map(({ fit }) => fit.sheets))} · 2-sided, flip on long edge`,
    pages: isCounting ? 0 : pages,
    print: printWords(isCounting ? 0 : pages, page.paper === 'legal'),
    warnings: warnings(students, fits, page.hear).map(({ words, fix }) => ({
      words,
      fix: fix?.name ?? '',
      first: fix?.first ?? null,
    })),
  };
}

type Around = Pick<PrintPageState, 'copyId' | 'said' | 'choosing' | 'elsewhere' | 'report' | 'drafts' | 'box'>;

export function stateOf(page: PrintReportsPage, zoom: ReturnType<typeof useZoom>, around: Around): PrintPageState {
  const { students, picks, view, shown, filled, told } = page;
  const line = lineOf(page);
  const step = (by: 1 | -1) => String(zoomStep(zoom.scale, view, by) ?? '');
  return {
    students: students.map(({ id, name }) => {
      const of = filled.get(id);
      const badge = of ? badgeOf(of.fit) : null;
      const isSaid = badge !== null && badge.look !== 'ok';
      return {
        id,
        name,
        isPicked: !picks || picks.includes(id),
        badge: isSaid ? badge.words : '',
        badgeWhy: isSaid ? badge.why : '',
        isOver: badge?.look === 'over',
      };
    }),
    picked: picksName(students, picks),
    view,
    shown: view === 'one' ? (shown?.id ?? null) : null,
    canBack: page.previous !== null,
    canNext: page.next !== null,
    paper: page.paper,
    empty: emptyOf(page),
    line: line?.words ?? '',
    tooLong: line?.tooLong ?? '',
    zoom: String(zoom.zoom),
    zoomName: zoomName(zoom.zoom),
    zooms: zoomChoices(view),
    zoomOut: step(-1),
    zoomIn: step(1),
    panel: panelShown(page),
    told: told && { key: told.key, words: told.words },
    ...around,
  };
}

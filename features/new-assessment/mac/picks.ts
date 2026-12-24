// What the form's own windows and lists show on the Mac: competencies to choose, a past assessment, a rubric, and the
// teacher's own wording.
import { readChoosable } from '../../../data-api/choosable.ts';
import type { ChoosingView } from '../../../data-api/competencyUse.ts';
import { readChoosingView, readCompetencyMore } from '../../../data-api/competencyUse.ts';
import { readCompetencies } from '../../../data-api/competencies.ts';
import type { ClassId, CompetencyId, LinkedTagId, RubricId } from '../../../data-api/ids.ts';
import { readOwnWords, saveOwnWords } from '../../../data-api/levelWording.ts';
import { readRubrics } from '../../../data-api/newAssessment.ts';
import { readOtherClasses } from '../../../data-api/otherClasses.ts';
import { readPastWork } from '../../../data-api/pastWork.ts';
import { asCopied, isSameCurriculum } from '../../../data-api/rubricElsewhere.ts';
import { levelName } from '../../../data-api/rubricLevels.ts';
import { folderTick } from '../../../data-api/ticks.ts';
import { readWholeRubric } from '../../../data-api/wholeRubric.ts';
import { chosenWords, foldersShown } from '../model/choosing.ts';
import { countOf, LABELS } from '../model/labels.ts';
import { heldForm } from '../model/page.ts';
import type { PastGroup } from '../model/past.ts';
import { pastGroups } from '../model/past.ts';
import type { PickGroup } from '../model/rubricPick.ts';
import { codesOf, copyWords, pickGroups, usedWords } from '../model/rubricPick.ts';
import { folderTip, notCounted } from '../model/tips.ts';
import { tipText } from './choices.ts';
import type { RubricLook } from './rubricLook.ts';
import { lookOf } from './rubricLook.ts';

interface ChoosingOne {
  readonly id: CompetencyId;
  readonly code: string;
  readonly name: string;
  /** Its whole wording. '' when its name says it all. */
  readonly wording: string;
  readonly colour: string;
  readonly statements: readonly string[];
  /** "Scored 3× this year" */
  readonly used: string;
}

interface ChoosingGroup {
  readonly key: string;
  readonly name: string;
  readonly course: string;
  readonly tip: string;
  readonly tick: 'all' | 'some' | 'none';
  readonly ones: readonly ChoosingOne[];
}

export interface FormChoosing {
  readonly view: ChoosingView;
  /** "3 chosen" */
  readonly count: string;
  readonly folders: readonly ChoosingGroup[];
}

/** Choose Competencies, for a search, with these ticked. */
export function readFormChoosing(search: string, ticked: readonly CompetencyId[]): FormChoosing | null {
  const form = heldForm()?.form;
  if (!form) return null;
  const { classId } = form;
  const all = readChoosable(classId);
  const more = readCompetencyMore(classId, notCounted(form));
  const chosen = ticked.filter(id => all.some(one => one.id === id));
  return {
    view: readChoosingView(),
    count: chosenWords(chosen.length),
    folders: foldersShown(readCompetencies(classId), all, search, more).map(folder => ({
      key: folder.id ?? 'none',
      name: folder.name,
      course: folder.course,
      tip: tipText(folderTip(folder, more)),
      tick: folderTick(folder, chosen),
      ones: folder.competencies.map(({ id, code, name, wording, colour }) => {
        const own = more.find(each => each.id === id);
        return {
          id,
          code,
          name,
          wording: wording === name ? '' : wording,
          colour,
          statements: own?.statements ?? [],
          used: `Scored ${own?.use.count ?? 0}× this year`,
        };
      }),
    })),
  };
}

export interface FormPast {
  readonly groups: readonly PastGroup[];
  readonly none: string;
}

/** Start From a Past Assessment. The other classes show as each loads. */
export function readFormPast(search: string): FormPast {
  const classId = heldForm()?.form.classId;
  if (!classId) return { groups: [], none: '' };
  const none = search || readPastWork(classId).length ? LABELS.noPastMatch : LABELS.noPast;
  return { groups: pastGroups(classId, search), none };
}

export interface FormRubricPick {
  readonly groups: readonly PickGroup[];
  readonly chosen: RubricId | null;
  readonly look: RubricLook | null;
  /** Beside its name: "3 criteria · C1 C2". */
  readonly meta: string;
  /** Where it has been used, or what a copy brings. */
  readonly foot: string;
  /** In place of the list when there is nothing in it. */
  readonly none: string;
}

const NO_PICK: FormRubricPick = { groups: [], chosen: null, look: null, meta: '', foot: '', none: '' };

/** Choose a Rubric: the class's own. `picked` is null until one is. */
export function readFormRubrics(search: string, picked: RubricId | null): FormRubricPick {
  const form = heldForm()?.form;
  if (!form) return NO_PICK;
  const { classId, draft } = form;
  const groups = pickGroups(classId, search, draft.competencyIds);
  const rows = groups.flatMap(group => group.rows);
  const wanted = picked ?? draft.rubricId;
  const chosen = rows.find(({ id }) => id === wanted)?.id ?? rows[0]?.id ?? null;
  const rubric = chosen && readWholeRubric(classId, chosen);
  const all = readRubrics(classId);
  const codes = codesOf(classId, all.find(({ id }) => id === chosen)?.competencyIds ?? null);
  return {
    groups,
    chosen,
    look: rubric && lookOf(classId, rubric),
    meta: rubric ? [countOf(rubric.rows.length, 'criterion', 'criteria'), codes].filter(Boolean).join(' · ') : '',
    foot: chosen ? usedWords(classId, chosen) : '',
    none: all.length ? LABELS.noMatchRubric : LABELS.noRubrics,
  };
}

/** Copy From Another Class. `isHere`: that class has loaded. */
export function readRubricsFrom(from: ClassId, picked: RubricId | null, isHere: boolean): FormRubricPick {
  const form = heldForm()?.form;
  if (!form) return NO_PICK;
  const isAlike = isSameCurriculum(form.classId, from);
  const name = readOtherClasses(form.classId).find(({ id }) => id === from)?.name ?? '';
  const list = isHere ? readRubrics(from) : [];
  const chosen = (list.find(({ id }) => id === picked) ?? list[0])?.id ?? null;
  const rubric = chosen && readWholeRubric(from, chosen);
  const rows = list.map(({ id, name: called, competencyIds }) => ({
    id,
    name: called,
    codes: isAlike ? codesOf(from, competencyIds) : '',
    last: '',
  }));
  return {
    groups: rows.length ? [{ name: countOf(rows.length, 'rubric'), rows }] : [],
    chosen,
    look: rubric && lookOf(from, asCopied(rubric, isAlike)),
    meta: '',
    foot: copyWords(name, isAlike),
    none: isHere ? `${name} has no rubrics.` : LABELS.loading,
  };
}

interface WordingLine {
  readonly level: number;
  readonly name: string;
  readonly text: string;
  /** The bank's, used while its own is empty. */
  readonly hint: string;
}

export interface FormWording {
  readonly tagId: LinkedTagId;
  readonly name: string;
  readonly lines: readonly WordingLine[];
}

/** Edit My Wording: the ticked competencies, each at its four levels. */
export function readFormWording(): readonly FormWording[] {
  const form = heldForm()?.form;
  if (!form) return [];
  return readChoosable(form.classId)
    .filter(({ id }) => form.draft.competencyIds.includes(id))
    .map(({ storedAs, code, name }) => ({
      tagId: storedAs,
      name: `${code} · ${name}`,
      lines: readOwnWords(form.classId, storedAs).map(({ level, own, bank }) => ({
        level,
        name: levelName(level),
        text: own,
        hint: bank,
      })),
    }));
}

export function formWordingSaved(written: readonly FormWording[]): void {
  const classId = heldForm()?.form.classId;
  if (!classId) return;
  const lines = written.flatMap(({ tagId, lines: own }) => own.map(({ level, text }) => ({ tagId, level, text })));
  saveOwnWords(classId, lines);
}

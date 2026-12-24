// The lines a teacher writes or ticks once for a class's comments: support, language goals and the closing sentence, kept
// with the class's report settings, and the late work line, which is the class's Late Work Policy.
import { may } from './access.ts';
import { fieldsOf, listOf } from './check.ts';
import type { ClassId, StudentId } from './ids.ts';
import './layer.ts';
import { updateCourse } from '../shared/data-courses-terms.ts';
import { getReportConfig, saveReportConfig } from '../shared/data-term-ratings.ts';

export type LineKind = 'support' | 'language';

/** Where each kind is kept: the ones ticked, the teacher's own, and each student's pick in a report. */
const KEPT = {
  support: { chosen: 'supportChosen', own: 'supportOwn', picks: 'supportFor' },
  language: { chosen: 'languageGoalsChosen', own: 'languageGoalsOwn', picks: 'languageGoalsFor' },
} as const;

const settingsOf = (classId: ClassId) => fieldsOf(fieldsOf(getReportConfig(classId))['commentSettings']);

/** Changes only what is given: the rest of the class's report setup stays. */
function saveSettings(classId: ClassId, change: Readonly<Record<string, unknown>>): boolean {
  if (!may(classId, 'edit')) return false;
  const setup = fieldsOf(getReportConfig(classId));
  saveReportConfig(classId, { ...setup, commentSettings: { ...settingsOf(classId), ...change } });
  return true;
}

/** Ticks a line for the class, or takes the tick off. */
export function tickLine(classId: ClassId, kind: LineKind, line: string, isOn: boolean): boolean {
  const { chosen } = KEPT[kind];
  const others = listOf(settingsOf(classId)[chosen]).filter(each => each !== line);
  return saveSettings(classId, { [chosen]: isOn ? [...others, line] : others });
}

/** Adds a line of the teacher's own, ticked. */
export function addLine(classId: ClassId, kind: LineKind, text: string): boolean {
  const { chosen, own } = KEPT[kind];
  const settings = settingsOf(classId);
  const id = `own-${Date.now().toString(36)}`;
  return saveSettings(classId, {
    [own]: [...listOf(settings[own]), { id, text }],
    [chosen]: [...listOf(settings[chosen]), id],
  });
}

/** One student's line in one report. 'none' leaves the sentence out for them. */
export function pickLine(
  classId: ClassId,
  kind: LineKind,
  studentId: StudentId,
  report: number,
  line: string,
): boolean {
  const { picks } = KEPT[kind];
  const all = fieldsOf(settingsOf(classId)[picks]);
  const term = `term-${report}`;
  // A language goal is left out until one is picked, so none is no pick.
  const pick = kind === 'language' && line === 'none' ? null : line;
  return saveSettings(classId, { [picks]: { ...all, [term]: { ...fieldsOf(all[term]), [studentId]: pick } } });
}

export const saveClosing = (classId: ClassId, closing: string): boolean => saveSettings(classId, { closing });

export function saveLateLine(classId: ClassId, line: string): boolean {
  if (!may(classId, 'edit')) return false;
  updateCourse(classId, { lateWorkPolicy: line || null });
  return true;
}

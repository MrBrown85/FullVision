// The lines a teacher writes or ticks once for a class's comments: support, language goals and the closing sentence, kept
// with the class's report settings, and the late work line, which is the class's Late Work Policy.
import { may } from './access.ts';
import type { Fields } from './check.ts';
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
function saveSettings(classId: ClassId, change: Fields): boolean {
  if (!may(classId, 'edit')) return false;
  const setup = fieldsOf(getReportConfig(classId));
  saveReportConfig(classId, { ...setup, commentSettings: { ...settingsOf(classId), ...change } });
  return true;
}

/** What each of these changes of a class's settings. */
export const lineChanges = {
  tick(settings: Fields, kind: LineKind, line: string, isOn: boolean): Fields {
    const { chosen } = KEPT[kind];
    const others = listOf(settings[chosen]).filter(each => each !== line);
    return { [chosen]: isOn ? [...others, line] : others };
  },
  add(settings: Fields, kind: LineKind, text: string): Fields {
    const { chosen, own } = KEPT[kind];
    const id = `own-${Date.now().toString(36)}`;
    return { [own]: [...listOf(settings[own]), { id, text }], [chosen]: [...listOf(settings[chosen]), id] };
  },
  pick(settings: Fields, kind: LineKind, studentId: StudentId, report: number, line: string): Fields {
    const { picks } = KEPT[kind];
    const all = fieldsOf(settings[picks]);
    const term = `term-${report}`;
    // A language goal is left out until one is picked, so none is no pick.
    const pick = kind === 'language' && line === 'none' ? null : line;
    return { [picks]: { ...all, [term]: { ...fieldsOf(all[term]), [studentId]: pick } } };
  },
};

/** Ticks a line for the class, or takes the tick off. */
export const tickLine = (classId: ClassId, kind: LineKind, line: string, isOn: boolean): boolean =>
  saveSettings(classId, lineChanges.tick(settingsOf(classId), kind, line, isOn));

/** Adds a line of the teacher's own, ticked. */
export const addLine = (classId: ClassId, kind: LineKind, text: string): boolean =>
  saveSettings(classId, lineChanges.add(settingsOf(classId), kind, text));

/** One student's line in one report. 'none' leaves the sentence out for them. */
export const pickLine = (
  classId: ClassId,
  kind: LineKind,
  studentId: StudentId,
  report: number,
  line: string,
): boolean => saveSettings(classId, lineChanges.pick(settingsOf(classId), kind, studentId, report, line));

export const saveClosing = (classId: ClassId, closing: string): boolean => saveSettings(classId, { closing });

export function saveLateLine(classId: ClassId, line: string): boolean {
  if (!may(classId, 'edit')) return false;
  updateCourse(classId, { lateWorkPolicy: line || null });
  return true;
}

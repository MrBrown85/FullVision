// Class Actions: archiving a class and copying it. backup.ts saves one as a file.
import { may } from './access.ts';
import { fieldsOf, listOf, numberOf, textOf } from './check.ts';
import { readClassState } from './classes.ts';
import type { ClassId } from './ids.ts';
import { toClassId } from './ids.ts';
import './layer.ts';
import { categoryCalcMode, getCategories, saveCategories } from '../shared/data-categories.ts';
import { getCourseConfig, saveCourseConfig } from '../shared/data-config-settings.ts';
import { getActiveCourse, isCourseArchived } from '../shared/data-course-list.ts';
import { normalizeCourseBlock, updateCourse } from '../shared/data-courses-terms.ts';
import { getLearningMap, withFreshLearningMapIds } from '../shared/data-learning-map.ts';
import { uid } from '../shared/data-utilities.ts';
import { COURSES } from '../shared/data.ts';
import type { NewClassAnswer } from './makeClass.ts';
import { makeClass, makeOnce, mapSaver, needsConnection, refusedClass } from './makeClass.ts';
import { openClass } from './open.ts';

/** Its students and grades stay as they are. Archiving the open class opens the first one in use. False when it was
    refused. */
export async function setArchived(classId: ClassId, archived: boolean): Promise<boolean> {
  if (!may(classId, 'manage')) return false;
  updateCourse(classId, { archived });
  if (!archived || getActiveCourse() !== classId) return true;
  const next = Object.keys(COURSES).find(id => id !== classId && !isCourseArchived(id));
  if (next) await openClass(toClassId(next));
  return true;
}

/** Saves these settings to the copy, less the terms (their dates are one school year's) and the Student Page, which starts
    off. */
function settingsSaver(settings: Record<string, unknown>): (id: string) => void {
  Reflect.deleteProperty(settings, 'reportingTerms');
  Reflect.deleteProperty(settings, 'student_page_enabled');
  return id => {
    if (Object.keys(settings).length) saveCourseConfig(id, settings);
  };
}

/** Its categories, in order, as new rows. */
function categoriesOf(classId: ClassId) {
  const orderOf = (row: Readonly<Record<string, unknown>>) => numberOf(row['displayOrder']) ?? 0;
  const rows = listOf(getCategories(classId)).filter(Boolean).map(fieldsOf);
  return rows
    .sort((one, other) => orderOf(one) - orderOf(other))
    .map((row, at) => ({
      id: uid(),
      name: textOf(row['name']),
      weight: numberOf(row['weight']) ?? 0,
      displayOrder: at,
      calcMode: categoryCalcMode(row),
    }));
}

/** Its competencies under ids of this device's own: new rows, never the first class's. */
function competencySaver(classId: ClassId) {
  const map = fieldsOf(getLearningMap(classId));
  const isEmpty = !listOf(map['subjects']).length && !listOf(map['sections']).length;
  return isEmpty ? null : mapSaver(withFreshLearningMapIds(getLearningMap(classId)));
}

function copyOf(classId: ClassId, block: string): Promise<NewClassAnswer> {
  const row = fieldsOf(fieldsOf(COURSES)[classId]);
  const name = textOf(row['name']);
  // As the class is now: it can change while the copy is made.
  const saveSettings = settingsSaver(structuredClone({ ...fieldsOf(getCourseConfig(classId)) }));
  const [categories, saveMap] = [categoriesOf(classId), competencySaver(classId)];
  const course = {
    block,
    name: block ? name : `${name} (Copy)`,
    gradeLevel: textOf(row['gradeLevel']),
    description: textOf(row['description']),
    lateWorkPolicy: textOf(row['lateWorkPolicy']) || null,
    gradingSystem: textOf(row['gradingSystem']) || 'proficiency',
    calcMethod: textOf(row['calcMethod']) || 'average',
    decayWeight: numberOf(row['decayWeight']) || 0.65,
  };
  const save = (id: string) => {
    saveSettings(id);
    if (categories.length) saveCategories(id, categories);
  };
  return makeClass(course, { save, saveMap, courses: listOf(row['curriculumTags']).map(textOf) });
}

/** Duplicate: its settings, curriculum and categories, and no students, assessments or rubrics. Pressed again after
    'competencies not saved', it finishes that copy and makes no second one. */
export function duplicateClass(classId: ClassId, block: string): Promise<NewClassAnswer> {
  if (!may(classId, 'manage')) return Promise.resolve(refusedClass('not allowed'));
  if (needsConnection()) return Promise.resolve(refusedClass('needs connection'));
  if (readClassState(classId) !== 'here') return Promise.resolve(refusedClass('not loaded'));
  const wanted = normalizeCourseBlock(block);
  return makeOnce(`copy|${classId}|${wanted}`, () => copyOf(classId, wanted));
}

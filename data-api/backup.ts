// Download Class Backup: everything the class holds, as one file. Restore makes a new class of it (shared/backup-restore.ts).
import { may } from './access.ts';
import { readClassState } from './classes.ts';
import type { ClassId } from './ids.ts';
import {
  COURSES,
  courseToday,
  getAssessments,
  getAssignmentStatuses,
  getCategories,
  getCourseConfig,
  getCustomTags,
  getFlags,
  getGoals,
  getLearningMap,
  getModules,
  getNotes,
  getOverrides,
  getQuickObs,
  getReflections,
  getReportConfig,
  getRubricChecks,
  getRubrics,
  getScores,
  getStudents,
  getTermRatings,
  loadBackupRules,
} from './layer.ts';

/** A file for the page to save. */
export interface BackupFile {
  readonly name: string;
  readonly text: string;
}

/** Null when the class isn't all here: a file without its students would look like a backup and be none. */
export async function classBackup(classId: ClassId): Promise<BackupFile | null> {
  const { FVBackupRestore: rules } = await loadBackupRules();
  const state = readClassState(classId);
  if (!may(classId, 'manage') || (state !== 'here' && state !== 'offline')) return null;
  const all: Readonly<Record<string, unknown>> = {
    course: classId,
    savedAt: new Date().toISOString(),
    photos: rules.photosNote(classId),
    bulletins: rules.BULLETINS_NOTE,
    quizzes: rules.QUIZZES_NOTE,
    courseInfo: COURSES[classId],
    students: getStudents(classId),
    categories: getCategories(classId),
    assessments: getAssessments(classId),
    scores: getScores(classId),
    overrides: getOverrides(classId),
    notes: getNotes(classId),
    config: getCourseConfig(classId),
    learningMap: getLearningMap(classId),
    modules: getModules(classId),
    rubrics: getRubrics(classId),
    rubricChecks: getRubricChecks(classId),
    statuses: getAssignmentStatuses(classId),
    flags: getFlags(classId),
    goals: getGoals(classId),
    reflections: getReflections(classId),
    observations: getQuickObs(classId),
    termRatings: getTermRatings(classId),
    customTags: getCustomTags(classId),
    reportConfig: getReportConfig(classId),
  };
  return { name: `gradebook-${classId}-${courseToday(classId)}.json`, text: JSON.stringify(all, null, 2) };
}

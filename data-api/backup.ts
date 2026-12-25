// Download Class Backup: everything the class holds, as one file. Restore makes a new class of it (shared/backup-restore.ts).
import { may } from './access.ts';
import { readClassState } from './classes.ts';
import type { ClassId } from './ids.ts';
import './layer.ts';
import { getAssessments } from '../shared/data-assessments.ts';
import { getCategories } from '../shared/data-categories.ts';
import { getCourseConfig } from '../shared/data-config-settings.ts';
import { getLearningMap } from '../shared/data-learning-map.ts';
import { getCustomTags, getQuickObs } from '../shared/data-observations.ts';
import { getOverrides } from '../shared/data-overrides.ts';
import { getStudents } from '../shared/data-roster.ts';
import { getRubricChecks, getRubrics } from '../shared/data-rubrics.ts';
import { getAssignmentStatuses } from '../shared/data-scoring.ts';
import { getScores } from '../shared/data-shape-upgrades.ts';
import { getFlags, getGoals, getModules, getNotes, getReflections } from '../shared/data-student-records.ts';
import { getReportConfig, getTermRatings } from '../shared/data-term-ratings.ts';
import { COURSES, courseToday } from '../shared/data.ts';

/** A file for the page to save. */
export interface BackupFile {
  readonly name: string;
  readonly text: string;
}

/** Null when the class isn't all here: a file without its students would look like a backup and be none. */
export async function classBackup(classId: ClassId): Promise<BackupFile | null> {
  const { FVBackupRestore: rules } = await import('../shared/backup-restore.ts');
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

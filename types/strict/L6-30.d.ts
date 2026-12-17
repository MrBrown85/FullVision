// Shapes shared by the files of strict batch L6-30 (data-config-settings.js, data-markup.js, data-quiz-tries.js, cm-grading.js). Types only.

import type { Json } from '../database.js';

/** A setting as it is compared and sent: plain JSON. */
export type SettingValue = Json | undefined;

/** What the teacher chose with a click: { key: true } for a key, { view: { entry: true } } for an entry of a map. */
export interface PickedTree {
  [key: string]: boolean | PickedTree;
}

/** The teacher's dashboard preferences, read key by key. Each value is checked with _plainObject before it is read as a map. */
export interface PrefsTree {
  [key: string]: PrefsTree;
}

/** The teacher's preferences as saveConfig takes them (the copy in getConfig). */
export interface TeacherPrefs {
  activeCourse?: string | null;
  viewMode?: string | null;
  mobileViewMode?: string | null;
  mobileSortMode?: string | null;
  cardWidgetConfig?: SettingValue;
  dashboardPrefs?: PrefsTree | null;
  [key: string]: SettingValue;
}

/** A class's settings copy (getCourseConfig), as saveCourseConfig takes it. */
export interface CourseSettings {
  gradingSystem?: SettingValue;
  calcMethod?: SettingValue;
  decayWeight?: SettingValue;
  timezone?: SettingValue;
  lateWorkPolicy?: SettingValue;
  gradingScale?: SettingValue;
  categoryWeights?: SettingValue;
  roundPercent?: SettingValue;
  recentScoreLimit?: SettingValue;
  levelOrder?: SettingValue;
  foldersCountAsOne?: SettingValue;
  coursesCountEqually?: SettingValue;
  reportingTerms?: SettingValue;
  [key: string]: unknown;
}

/** An update_course patch: column name to value. */
export interface CoursePatch {
  [column: string]: SettingValue;
}

/** One mark on a page of work. Everything beyond `type` and a note's `text` is kept as sent. */
export interface Mark {
  type: string;
  text?: string;
}

/** A page's marks as save_markup takes them: { v: 1, marks: [...] }. */
export interface MarkPage {
  v?: number;
  marks: Mark[];
}

/** One page's marks as the teacher's working copy holds them (Demo Mode's store, or a signed-in class's _fbMarkupKept). */
export interface KeptMarkup {
  rev?: number;
  marks?: FlMarks;
  saved_at?: string | null;
  given?: FlMarks | null;
  given_rev?: number | null;
  given_at?: string | null;
  waiting?: boolean;
}

/** Demo Mode's stored feedback for a class (gb-student-feedback-<cid>). */
export interface FeedbackStore {
  markup: Record<string, KeptMarkup>;
  reflections: Record<string, Record<string, B20Reflection>>;
  revisions: Record<string, RevisionRequest>;
  idem: Record<string, unknown>;
  idem_order: string[];
}

/** list_assessment_markup's row for one page, as _markupRow makes it. */
export interface MarkupRow {
  file_id: string;
  enrollment_id: string;
  rev: number;
  marks: FlMarks;
  saved_at: string | null;
  given: FlMarks | null;
  given_rev: number | null;
  given_at: string | null;
  waiting: boolean;
}

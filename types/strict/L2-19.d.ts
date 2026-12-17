/** Shapes shared by batch L2-19 (the Draft and Returned file and its neighbours in shared/). */

/** How the class returns grades: When I Return Them, As Soon As I Save, or no choice made. */
export type ReturnChoice = 'on_return' | 'on_save' | null;

/** A change to the class's two settings: only what the action changes (saveReturnSettings). */
export interface ReturnPatch {
  student_page_enabled?: boolean;
  return_grades?: ReturnChoice;
}

/** The class's two settings, as the rule reads them (getReturnSettings). */
export interface ReturnSettings {
  student_page: boolean;
  return_grades: ReturnChoice;
}

/** What saveReturnSettings answers with. */
export interface ReturnAnswer {
  ok: boolean;
  error?: unknown;
}

/** The params of an outgoing write the Draft and Returned rule looks into (update_course's patch). */
export interface UpdateCourseParams {
  p_patch?: Record<string, unknown>;
  [field: string]: unknown;
}

/** What the outbox hands _onReturnWriteRefused: the payload of a refused write. */
export interface RefusedPayload {
  p_assessment_id?: string;
  p_enrollment_ids?: string[];
  p_patch?: ReturnPatch;
  p_course_id?: string;
}

/** Row ids as a set. */
export type RowSet = Record<string, boolean>;

/** A group piece's split rows (shared/data-group-rows.js _groupRowSplit): the Each Student rows, and each student's own rows. */
export interface GroupSplit {
  unknown?: boolean;
  each: RowSet;
  apart: Record<string, RowSet>;
}

/** The scores cache of one class: { studentId: entries }. */
/** A score entry as the group rows read it: always under a row id. */
export type GroupEntry = FvScoreEntry & { tagId: string };

export type GroupScores = Record<string, GroupEntry[]>;

/** The two group-row keys, and the group grade set aside, as collab_config carries them. */
export interface CollabKeys {
  groupGradeAside?: unknown;
  eachStudent?: unknown;
  apart?: Record<string, unknown>;
}

/** A rubric row that carries the competencies it feeds (the rubric rows that _rubricLegacyKeyIndex keeps). */
export type FeedingCriterion = FvCriterion & { tagIds: string[] };

/** A score entry under a row id, on a piece of work (what the rubric key migration reads). */
export type KeyedEntry = FvScoreEntry & { assessmentId: string; tagId: string };

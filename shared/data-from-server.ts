// @ts-check
/* data-from-server.ts — The server's roster, assessment and score rows turned into the app's shapes.
   Moved from shared/data.ts with scripts/split/cut-module.mjs, as text, unchanged (docs/plans/data-split-map.md). */
import { isPointsScored, normalizeScoreMod, rubricScoreMod } from './constants.ts';
import { _dateOnly } from './data-utilities.ts';
import { scoreTypeFor } from './data-write-scores.ts';

// A roster row as a server list sends it (snake case) or as a client copy holds it (camel case): either spelling.
export interface RosterRow {
  enrollment_id?: string;
  enrollmentId?: string;
  id?: string;
  student_id?: string;
  studentId?: string;
  person_id?: string;
  personId?: string;
  first_name?: string;
  firstName?: string;
  last_name?: string;
  lastName?: string;
  preferred_name?: string;
  preferred?: string;
  preferred_first_name?: string;
  preferredFirstName?: string;
  pronouns?: string;
  student_number?: string;
  local_student_number?: string;
  studentNumber?: string;
  email?: string;
  date_of_birth?: string;
  dateOfBirth?: string;
  designations?: string[];
  designation_codes?: string[];
  enrolled_at?: string;
  enrolled_on?: string;
  enrolled_date?: string;
  enrolledDate?: string;
  attendance?: unknown[];
  sort_name?: string;
  roster_position?: number | string;
  rosterPosition?: number | string;
  is_flagged?: boolean | null;
  isFlagged?: boolean | null;
}
export function _canonicalRosterRowsToStudents(rows: RosterRow[] | null | undefined) {
  return (rows || [])
    .map(function (r) {
      return {
        id: (r.enrollment_id || r.enrollmentId || r.id || r.student_id || r.studentId) as string,
        personId: r.student_id || r.studentId || r.person_id || r.personId || null,
        firstName: r.first_name || r.firstName || '',
        lastName: r.last_name || r.lastName || '',
        preferred: r.preferred_name || r.preferred || r.preferred_first_name || r.preferredFirstName || '',
        pronouns: r.pronouns || '',
        studentNumber: r.student_number || r.local_student_number || r.studentNumber || '',
        email: r.email || '',
        dateOfBirth: r.date_of_birth || r.dateOfBirth || '',
        designations: r.designations || r.designation_codes || [],
        enrolledDate: _dateOnly(r.enrolled_at || r.enrolled_on || r.enrolled_date || r.enrolledDate),
        attendance: r.attendance || [],
        sortName: r.sort_name || '',
        rosterPosition: Number(r.roster_position || r.rosterPosition || 0),
        isFlagged: !!(r.is_flagged ?? r.isFlagged),
      };
    })
    .sort(function (a, b) {
      if (a.rosterPosition && b.rosterPosition && a.rosterPosition !== b.rosterPosition) {
        return a.rosterPosition - b.rosterPosition;
      }
      return fullName(a).localeCompare(fullName(b));
    });
}

// learning-map helpers (part) is in shared/data-map-helpers.js.

export function _assessmentFromDetail(existing: FvAssessment | null | undefined, detail: FvAssessmentDetail) {
  existing = existing || ({} as FvAssessment);
  var a = ((detail && detail.assessment) || {}) as NonNullable<FvAssessmentDetail['assessment']>;
  var linkedTags =
    detail && Array.isArray(detail.linked_tags)
      ? detail.linked_tags
      : detail && Array.isArray(detail.linkedTags)
        ? detail.linkedTags
        : [];
  var tagIds = linkedTags
    .map(function (tag: { id?: string }) {
      return tag && tag.id;
    })
    .filter(Boolean) as string[];
  var next = Object.assign({}, existing);
  if (a.id) next.id = a.id;
  if (a.title !== undefined) next.title = a.title || '';
  if (a.description !== undefined) next.description = a.description || '';
  if (a.category_id !== undefined) {
    next.categoryId = a.category_id || null;
    next.category_id = a.category_id || null;
  }
  if (a.score_mode !== undefined) {
    next.scoreMode = a.score_mode || 'proficiency';
    next.score_mode = a.score_mode || 'proficiency';
  }
  if (a.max_points !== undefined) {
    next.maxPoints = a.max_points != null ? Number(a.max_points) : null;
    next.max_points = next.maxPoints;
  }
  if (a.weight !== undefined) next.weight = a.weight != null ? Number(a.weight) : 1;
  if (a.date_assigned !== undefined) {
    next.date = _dateOnly(a.date_assigned);
    next.assigned_at = _dateOnly(a.date_assigned);
  }
  if (a.due_date !== undefined) {
    next.dueDate = _dateOnly(a.due_date);
    next.due_date = _dateOnly(a.due_date);
  }
  if (a.rubric_id !== undefined) next.rubricId = a.rubric_id || '';
  if (a.module_id !== undefined) next.moduleId = a.module_id || '';
  if (a.copy_group !== undefined) next.copyGroup = a.copy_group || null;
  if (a.is_draft !== undefined) next.isDraft = !!a.is_draft;
  if (a.students_see_factored !== undefined) next.studentsSeeFactored = !!a.students_see_factored;
  if (a.core_competency_ids !== undefined) next.coreCompetencyIds = _coreCompetencyIdsOf(a.core_competency_ids);
  if (a.evidence_type !== undefined) next.evidenceType = a.evidence_type || '';
  if (a.collab_mode !== undefined) next.collaboration = _localCollabModeFromCanonical(a.collab_mode || 'individual');
  if (a.collab_config !== undefined && a.collab_config) {
    if (a.collab_config.pairs) next.pairs = a.collab_config.pairs;
    if (a.collab_config.groups) next.groups = a.collab_config.groups;
    if (a.collab_config.excludedStudents) next.excludedStudents = a.collab_config.excludedStudents;
    if (a.collab_config.groupCount) next.groupCount = a.collab_config.groupCount;
    if (a.collab_config.gradedSeparately) next.gradedSeparately = a.collab_config.gradedSeparately;
    _groupKeysFromConfig(next, a.collab_config); // groupGradeAside, eachStudent, apart (shared/data-group-rows.js)
  }
  // The server's list is the truth, empty included: an assessment whose last
  // competency was unlinked has none.
  var sentTags = detail && (Array.isArray(detail.linked_tags) || Array.isArray(detail.linkedTags));
  if (tagIds.length || sentTags || !Array.isArray(next.tagIds)) {
    next.tagIds = tagIds;
    next.tag_ids = tagIds;
  }
  next.has_rubric = !!(a.rubric_id || detail.rubric);
  return next;
}

export function _pushHydratedScore(scores: Record<string, FvScoreEntry[]>, sid: string, entry: FvScoreEntry) {
  if (!sid || !entry || !entry.assessmentId) return;
  if (!scores[sid]) scores[sid] = [];
  var keyTag = entry.tagId || '';
  var existing = scores[sid].find(function (candidate) {
    return candidate.assessmentId === entry.assessmentId && (candidate.tagId || '') === keyTag;
  });
  if (existing) {
    // A criterion note the server no longer has is gone here too.
    if (!entry.critNote) delete existing.critNote;
    if (!entry.critBeyond) delete existing.critBeyond;
    if (!entry.critOwn) delete existing.critOwn;
    Object.assign(existing, entry);
  } else scores[sid].push(entry);
}

export function _scoreEntryFromCanonical(
  cid: string,
  assessment: FvAssessment,
  tagId: string,
  value: number | string | null | undefined,
  comment: string | null | undefined,
  modifier?: number | string | null,
  criterionComment?: string | null,
  criterionBeyond?: string | null,
  reportNote?: string | null,
  criterionOwn?: string | null,
) {
  var entry: FvScoreEntry = {
    // Deterministic, so loading the same server data twice writes the same
    // localStorage string: a changing value here made every load look like an
    // edit to other tabs, which then reloaded too.
    id: [assessment.id, tagId || 'overall'].join(':'),
    assessmentId: assessment.id,
    tagId: tagId || '',
    // No value on points or Complete/Incomplete work is no score (a 0 there
    // is a score); on proficiency work 0 is unscored.
    score: value == null || value === '' ? (isPointsScored(assessment) ? null : 0) : Number(value),
    date: assessment.date || assessment.assigned_at || courseToday(cid),
    type: scoreTypeFor(assessment),
    note: comment || '',
    created: assessment.date || assessment.assigned_at || '',
  };
  var onRubric = !isPointsScored(assessment) && !!(assessment.rubricId || assessment.rubric_id);
  var mod = onRubric ? rubricScoreMod(entry.score, modifier) : normalizeScoreMod(entry.score, modifier);
  if (mod) entry.mod = mod;
  // The teacher's note on a rubric criterion (set on every score key the
  // criterion fans out to) or on a competency, printed on the rubric handout.
  if (criterionComment) entry.critNote = String(criterionComment);
  // A single-point rubric's Went Beyond note (rubric_score.beyond).
  if (criterionBeyond) entry.critBeyond = String(criterionBeyond);
  // Pair and group work: the line for this student alone under the
  // group's comment (rubric_score.own_comment). Never copied to the group.
  if (criterionOwn) entry.critOwn = String(criterionOwn);
  // The Note for the Report on the whole piece (score.report_note), set on
  // every score entry of the cell, like the overall comment.
  if (reportNote) entry.reportNote = String(reportNote);
  return entry;
}

// The bridge: the classic files read these as globals until each imports them.
Object.assign(window, {
  _canonicalRosterRowsToStudents,
  _assessmentFromDetail,
  _pushHydratedScore,
  _scoreEntryFromCanonical,
});

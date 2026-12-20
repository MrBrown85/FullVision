// The web files the grader reads that the pack does not hold yet, and a few names every file here uses.
import '../../../../shared/writing-model.ts';
import '../../../../shared/writing-marks-rule.ts';
import '../../../../shared/writing-rule.ts';
import '../../../../shared/writing-work.ts';
import '../../../../shared/kept-file.ts';
import '../../../../shared/rubric-comments.ts';
import '../../../../shared/competency-wording.ts';
import '../../../../shared/team-groups.ts';
import '../../../../shared/data-teams.ts';
import '../../../../shared/data-teams-demo.ts';
import '../../../../shared/data-teams-live.ts';
import '../../../../teacher/team-teacher-model.ts';
import '../../../../teacher-mobile/grade-audio-model.ts';
import '../../../../shared/app-badge-teacher.ts';

export const pieces = cid => getAssignedAssessments(cid) || [];
export const pieceOf = (cid, aid) => pieces(cid).find(a => a.id === aid) || null;
export const studentOf = (cid, sid) => getStudents(cid).find(s => s.id === sid) || null;
export const first = st => (st && (displayNameFirst(st) || displayName(st))) || '';
/** "Logan F." */
export const shortName = st => {
  const last = String((st && st.lastName) || '').trim();
  return first(st) + (last ? ' ' + last.charAt(0) + '.' : '');
};
export const roster = (cid, how) => sortStudents(getStudents(cid).slice(), how || 'alpha').map(s => s.id);
export const holdsGrades = cid => !!getReturnSettings(cid).student_page && GradeState.holds(getReturnSettings(cid));
export const takesWork = (cid, a) => !!a && GraderWork.workOn(cid, a);
export const workDay = ts => (ts ? formatShortDate(String(ts).slice(0, 10)) : '');
export const newestFirst = list => list.slice().sort((a, b) => (b.date || '').localeCompare(a.date || ''));
export const isGraded = (cid, sid, a) =>
  (getScores(cid)[sid] || []).some(s => s.assessmentId === a.id && isScoreEntered(a, s));
export const counts = (cid, a) => (takesWork(cid, a) ? GraderWork.workCounts(cid, a.id, roster(cid)) : null);

/** "Labs · Dec 11", the line under a piece's title. */
export const dateOf = a =>
  a.date ? parseLocalDate(a.date).toLocaleDateString('en-CA', { month: 'short', day: 'numeric' }) : 'No Date';

export const lineOf = (cid, a) =>
  [showsCategoryBadge(cid, a) ? getAssessmentCategoryName(cid, a) : '', dateOf(a)].filter(Boolean).join(' · ');

export const levelName = lv => PROF_LABELS[lv] || '';

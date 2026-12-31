// @ts-check
/* data-grades.ts — what the old data layer asks the old grade math (shared/calc.ts): the calculated level beside one set by
   hand, the first version's result under a revision, and the class in order of grade. The live site has neither file
   (data-api/layerGrades.ts): it sends what waited on a device, and no save asks for a grade. */
import {
  assessmentCellValue,
  courseGradeMode,
  getCourseLetterData,
  getOverallProficiency,
  getSectionProficiencyRaw,
  printedLevel,
  withReturnedOnly,
} from './calc.ts';
import { _revisionHidden, _revisionNewest, _revisionScoring } from './data-revisions.ts';
import { _gradeCopyEntries } from './data-server-rows.ts';
import { seedFrom } from './data-demo.ts';
import { gradeOrders } from './data-shape-upgrades.ts';
import { bumpGradeData } from './grade-version.ts';

/* get_class_bundle doesn't compute grades, including the "calculated" level
   shown beside a teacher override. Work it out here, as setting an override
   does (calc.js). */
export function _fillOverrideCalculated(cid: string) {
  var overrides = _cache.overrides[cid];
  if (!overrides || !COURSES[cid]) return;
  bumpGradeData();
  var changed = false;
  Object.keys(overrides).forEach(function (sid) {
    Object.keys(overrides[sid] || {}).forEach(function (sectionId) {
      var o = overrides[sid][sectionId];
      if (!o || o.calculated != null) return;
      try {
        // As calc.js saves it (setSectionOverride): the printed figure.
        o.calculated = printedLevel(getSectionProficiencyRaw(cid, sid, sectionId));
        changed = true;
      } catch (e) {
        console.warn('Could not work out the calculated level for an override:', e);
      }
    });
  });
  if (changed) _persistLoadedField(cid, 'overrides', overrides);
}

/* The first version's result, worked out by calc.js as the student page
   works out any result (assessmentCellValue on returned grades), with this
   one piece read as the request's first_grade: Before and After's "2.7 ·
   67%". `forStudent`: null while the grade is hidden. null with no request
   or no first grade, and while Missing or Excused is on the piece (the
   cell would show the status). Nothing is kept: every grade outside this
   call is as before. */
export function getRevisionFirstCell(cid: string, sid: string, aid: string, forStudent?: boolean) {
  var r = _revisionNewest(cid, sid, aid);
  var a = _assessmentById(cid, aid);
  if (!r || !a || !r.first_grade || r.cancelled_at) return null;
  if (forStudent && _revisionHidden(cid, r)) return null;
  var status = getAssignmentStatus(cid, sid, aid);
  if (status === 'NS' || status === 'EXC') return null;
  var copy = GradeState.partInUse(r.first_grade, _revisionScoring(cid, a));
  if (!copy) return null;
  var working = getScores(cid) || {};
  var own = (Array.isArray(working[sid]) ? working[sid] : []).filter(function (e) {
    return e && e.assessmentId === aid;
  });
  _firstVersionScope = { cid: cid, sid: sid, aid: aid, entries: _gradeCopyEntries(cid, sid, aid, copy, own, working) };
  bumpGradeData();
  try {
    return withReturnedOnly(function () {
      return assessmentCellValue(cid, sid, a);
    });
  } finally {
    _firstVersionScope = null;
    bumpGradeData();
  }
}

gradeOrders.proficiency = function (c, cid) {
  var profMap: Record<string, number> = {};
  c.forEach(function (st: FvStudent) {
    profMap[st.id] = getOverallProficiency(cid, st.id) || 0;
  });
  return c.sort(function (a: FvStudent, b: FvStudent) {
    return profMap[b.id] - profMap[a.id];
  });
};
// Lowest grade first, as the class is set to grade: percent for a Letter class, proficiency otherwise. Students with no
// grade yet go last.
gradeOrders.gradeLow = function (c, cid) {
  var letter = courseGradeMode(cid) === 'letter';
  var gradeMap: Record<string, number | null> = {};
  c.forEach(function (st: FvStudent) {
    var v = letter ? getCourseLetterData(cid, st.id).R : getOverallProficiency(cid, st.id);
    gradeMap[st.id] = v! > 0 ? v : null;
  });
  return c.sort(function (a: FvStudent, b: FvStudent) {
    var va = gradeMap[a.id];
    var vb = gradeMap[b.id];
    if (va === null || vb === null) return Number(va === null) - Number(vb === null);
    return va - vb;
  });
};

// Demo Mode's class here has its own grades worked out as it is made.
seedFrom(() => import('./seed-data.js'));

// The bridge: the classic files read these as globals until each imports them.
Object.assign(window, { _fillOverrideCalculated, getRevisionFirstCell });

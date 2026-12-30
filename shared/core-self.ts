// @ts-check
/* Core Competency self-assessments: which reporting term they are read for,
   and each student's step this term. The student page (teacher/page-student.js)
   and the dashboard's Core Competencies card (teacher/dash-overview.js) both
   read them through here, so they always agree on the term.

   A step is the student's own (Beginning / Growing / Confident / Leading,
   CONFIDENCE_LABELS), never a teacher's grade. */

/* The reporting term the self-assessments are read for: the one picked
   (chosenOrdinal, the student page's term buttons), else the term in view
   (activeTerm), else the term today falls in, else the last one.
   → { terms, pick, key } with key 'T' + the term's ordinal; a class without
   terms gives { terms: [], key: '' } and no pick. */
export function coreSelfTerm(
  cid: string,
  chosenOrdinal?: number | null,
  activeTerm?: { ordinal: number | null } | null,
) {
  var terms: FvReportingTerm[] = typeof getReportingTerms === 'function' ? getReportingTerms(cid) : [];
  if (!terms.length) return { terms: [], key: '' };
  var pick = terms.find(function (t) {
    return t.ordinal === chosenOrdinal;
  });
  if (!pick && activeTerm)
    pick = terms.find(function (t) {
      return t.ordinal === activeTerm.ordinal;
    });
  if (!pick) {
    var today = typeof getTodayStr === 'function' ? getTodayStr() : new Date().toISOString().slice(0, 10);
    pick =
      terms.find(function (t) {
        return t.starts_on <= today && today <= t.ends_on;
      }) || terms[terms.length - 1];
  }
  return { terms: terms, pick: pick, key: 'T' + pick.ordinal };
}

// The bridge: the classic files read these as globals until each imports them.
Object.assign(window, { coreSelfTerm });

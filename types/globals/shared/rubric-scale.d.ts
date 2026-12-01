// What shared/rubric-scale.js sets for other files to use, as the type check sees it.
interface Window {
  // Browse Sentences' cases (teacher/report-qn-browse-cases.js) and the
  // Observations card, the student's Voice and the class's report parts
  // (teacher/report-qn-voice-observations.js).
  // A rubric's own level columns (shared/rubric-scale.js).
  RubricScale: any;
}
declare var RubricScale: any;

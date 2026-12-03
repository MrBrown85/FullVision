// What teacher-mobile/grade-writing.js sets for other files to use, as the type check sees it.
interface Window {
  // The phone's grading card (W8): teacher-mobile/grade-writing.js.
  MGradeWriting: any;
}
// Set on window by teacher-mobile/grade-writing.js; read by name in files not type-checked yet.
declare var MGradeWriting: any;

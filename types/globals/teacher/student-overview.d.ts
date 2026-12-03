// What teacher/student-overview.js sets for other files to use, as the type check sees it.
interface Window {
  // The Overview's picture of the grade (teacher/student-overview.js).
  StudentOverview: unknown;
}
// Set on window by teacher/student-overview.js; read by name in files not type-checked yet.
declare var StudentOverview: any;

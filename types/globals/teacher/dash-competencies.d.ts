// What teacher/dash-competencies.js sets for other files to use, as the type check sees it.
interface Window {
  DashCompetencies: unknown;
}
// Set on window by teacher/dash-competencies.js; read by name in files not type-checked yet.
declare var DashCompetencies: any;

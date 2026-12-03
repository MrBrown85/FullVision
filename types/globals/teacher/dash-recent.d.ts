// What teacher/dash-recent.js sets for other files to use, as the type check sees it.
interface Window {
  DashRecent: unknown;
}
// Set on window by teacher/dash-recent.js; read by name in files not type-checked yet.
declare var DashRecent: any;

// What teacher/report-response.js sets for other files to use, as the type check sees it.
interface Window {
  ReportResponse: any;
}
// Set on window by teacher/report-response.js; read by name in files not type-checked yet.
declare var ReportResponse: any;

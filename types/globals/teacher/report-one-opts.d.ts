// What teacher/report-one-opts.js sets for other files to use, as the type check sees it.
interface Window {
  ReportOneOpts: unknown;
}
// Set on window by teacher/report-one-opts.js; read by name in files not type-checked yet.
declare var ReportOneOpts: any;

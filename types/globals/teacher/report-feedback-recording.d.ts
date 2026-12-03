// What teacher/report-feedback-recording.js sets for other files to use, as the type check sees it.
interface Window {
  ReportFeedbackRecording: { forItem(cid: string, student: any, aid: string): any; html(rec: any): string };
}
// Set on window by teacher/report-feedback-recording.js; read by name in files not type-checked yet.
declare var ReportFeedbackRecording: Window['ReportFeedbackRecording'];

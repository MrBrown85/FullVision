// What teacher/report-feedback-recording.js sets for other files to use, as the type check sees it.
interface Window {
  ReportFeedbackRecording: { forItem(cid: string, student: any, aid: string): any; html(rec: any): string };
}

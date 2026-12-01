// What teacher/print-box.js sets for other files to use, as the type check sees it.
interface Window {
  // One Print Box, the frame of every print dialog (teacher/print-box.js).
  PrintBox: any;
}
declare var PrintBox: Window['PrintBox'];

// What the student recording slice A3 sets for other files to use, as the type check sees it
// (s/rec-edit*.js, s/rec-trim.js, s/rec-file*.js, s/rec-link*.js, s/rec-wide*.js, s/rec-icons.js).
// RecEdit, RecFile and RecLink are declared with the hook points in types/rec-student.d.ts.
interface Window {
  RecIcons: any;
  RecEditMath: any;
  RecEditView: any;
  RecEditPlay: any;
  RecEditWave: any;
  RecEditSplit: any;
  RecTrim: any;
  RecFileKind: any;
  RecFileRead: any;
  RecLinkCheck: any;
  RecWide: any;
  RecWideMic: any;
}

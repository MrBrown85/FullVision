// What shared/name-match.js sets for other files to use, as the type check sees it.
// shared/name-match.js and teacher/add-work-tray.js (B3).
declare var NameMatch: {
  match(fileName: string, students: unknown[]): any;
  compare(a: string, b: string): number;
  plain(text: string): string;
  FILLER: string[];
};

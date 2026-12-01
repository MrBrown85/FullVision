// What teacher/report-one-copy.js sets for other files to use, as the type check sees it.
interface Window {
  ReportOneCopy: {
    classes(cid: string, key: string): { cid: string; name: string; own: boolean }[];
    copy(key: string, wording: unknown, cids: string[]): void;
    dialog(api: unknown, key: string): void;
  };
}
declare var ReportOneCopy: Window['ReportOneCopy'];

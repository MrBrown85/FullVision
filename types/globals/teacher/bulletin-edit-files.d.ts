// What teacher/bulletin-edit-files.js sets for other files to use, as the type check sees it.
interface Window {
  // A sent bulletin's files in the desktop's Edit box, each with Remove.
  BulletinEditFiles: {
    kept(b: unknown, removed: string[]): any[];
    pages(b: unknown, removed: string[]): number;
    chipsHtml(b: unknown, removed: string[]): string;
  };
}
declare var BulletinEditFiles: Window['BulletinEditFiles'];

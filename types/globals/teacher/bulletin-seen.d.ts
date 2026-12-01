// What teacher/bulletin-seen.js sets for other files to use, as the type check sees it.
interface Window {
  BulletinSeen: { bodyHtml(b: unknown, st: unknown, nameOf: (id: string) => string, manageHref: string): string };
}
declare var BulletinSeen: Window['BulletinSeen'];

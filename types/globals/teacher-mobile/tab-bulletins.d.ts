// What teacher-mobile/tab-bulletins.js sets for other files to use, as the type check sees it.
interface Window {
  MBulletins: unknown;
}
// Set on window by teacher-mobile/tab-bulletins.js; read by name in files not type-checked yet.
declare var MBulletins: any;

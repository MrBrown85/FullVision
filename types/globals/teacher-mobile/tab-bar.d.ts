// What teacher-mobile/tab-bar.js sets for other files to use, as the type check sees it.
interface Window {
  // The phone's tab bar and last tab (teacher-mobile/tab-bar.js).
  MTabBar: unknown;
}
// Set on window by teacher-mobile/tab-bar.js; read by name in files not type-checked yet.
declare var MTabBar: any;

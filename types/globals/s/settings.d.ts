// What s/settings.js sets for other files to use, as the type check sees it.
interface Window {
  // The student page's Settings helpers (s/settings.js): Text Size's words and
  // classes, and the keys for Settings and Log Out? over the page.
  StudentSettings: unknown;
}
// Set on window by s/settings.js; read by name in files not type-checked yet.
declare var StudentSettings: any;

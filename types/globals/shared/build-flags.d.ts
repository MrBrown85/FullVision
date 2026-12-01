// What shared/build-flags.js sets for other files to use, as the type check sees it.
interface Window {
  // Build flags (shared/build-flags.js): unfinished work stays behind one.
  BuildFlags: { on(name: string): boolean };
}
declare var BuildFlags: { on(name: string): boolean };

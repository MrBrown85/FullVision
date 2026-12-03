// What shared/data-demo.js sets for other files to use, as the type check sees it.
interface Window {
  // Set by shared/data-demo.js.
  loadSeedIfNeeded(): Promise<unknown>;
  resetDemoData(): Promise<void>;
  leaveDemoMode(href: string, opts?: { force?: boolean }): Promise<{ unsent?: number } | null | undefined>;
  leaveDemoUnsentText(n: number): string;
}
// Set on window by shared/data-demo.js; read by name in files not type-checked yet.
declare var loadSeedIfNeeded: Window['loadSeedIfNeeded'];
declare var resetDemoData: Window['resetDemoData'];

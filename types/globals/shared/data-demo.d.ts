// What shared/data-demo.js sets for other files to use, as the type check sees it.
interface Window {
  // Set by shared/data-demo.js.
  loadSeedIfNeeded(): Promise<unknown>;
  resetDemoData(): Promise<void>;
  leaveDemoMode(href: string, opts?: { force?: boolean }): Promise<unknown>;
  leaveDemoUnsentText(n: number): string;
}

// What teacher-mobile/settings-sheet.ts sets for other files to use, as the type check sees it.
// Set on window by teacher-mobile/settings-sheet.ts; read by name in files not type-checked yet.
declare var MSettingsSheet: {
  html(o: { name?: string; email?: string; syncedAt?: string | number | Date | null; version: string }): string;
  /** Delete Account's question. `problem`: why it was not done, or ''. */
  deleteHtml(problem: string): string;
};

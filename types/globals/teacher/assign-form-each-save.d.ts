// What teacher/assign-form-each-save.js sets for other files to use: what Save does with Grade Individually's ticks.
declare var AssignFormEachSave: {
  askFirst(ps: any, before: any, next: any, retry: () => void): boolean;
  save(ps: any, aid: string, redraw: () => void): { text: string; undo: () => void } | null;
  toast(u: { text: string; undo: () => void } | null): void;
  reset(): void;
};

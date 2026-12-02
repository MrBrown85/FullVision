// What teacher/assign-form-each.js sets for other files to use: Grade Individually on the assessment form.
declare var AssignFormEach: {
  gridOpts(ps: any, kind: 'rubric' | 'tags'): { rowExtra?: (c: any) => string };
  blankTick(ps: any, c: any, i: number): string;
  snapshot(ps: any): string;
  press(ps: any, id: string): void;
  ok(ps: any): boolean;
  save(ps: any, aid: string, redraw: () => void): { text: string; undo: () => void } | null;
  toast(u: { text: string; undo: () => void } | null): void;
  copied(ps: any, from: Record<string, string>): void;
  off(): void;
};

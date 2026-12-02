// What teacher/assign-form-each.js sets for other files to use: Grade Individually on the assessment form.
declare var AssignFormEach: {
  gridOpts(ps: any, kind: 'rubric' | 'tags'): { rowExtra?: (c: any) => string };
  blankTick(ps: any, c: any, i: number): string;
  snapshot(ps: any): string;
  press(ps: any, id: string): void;
  save(ps: any, aid: string, redraw: () => void): void;
  off(): void;
};

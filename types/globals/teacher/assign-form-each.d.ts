// What teacher/assign-form-each.js sets for other files to use: Grade Individually on the assessment form.
declare var AssignFormEach: {
  gridOpts(ps: any, kind: 'rubric' | 'tags'): { rowExtra?: (c: any) => string };
  blankTick(ps: any, c: any, i: number): string;
  snapshot(ps: any): string;
  press(ps: any, id: string): void;
  /** A press on the Rubric Bank editor window's tick: the rubric's default (G6). */
  pressDefault(btn: HTMLElement): void;
  /** A rubric built on the form takes the form's ticks as its defaults (G6). */
  keepAsDefaults(ps: any, rubric: any): void;
  ok(ps: any): boolean;
  copied(ps: any, from: Record<string, string>): void;
  reset(ps: any): void;
  /** Its helpers, for teacher/assign-form-each-save.js. */
  _in: any;
  off(): void;
};

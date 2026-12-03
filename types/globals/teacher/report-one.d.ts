// What teacher/report-one.js sets for other files to use, as the type check sees it.
// One Report's model (teacher/report-one.js, not checked yet). Only the
// members the Voice and Observations piece uses are typed.
declare var ReportOne: {
  FEEDBACK: { key: string; opt: string; label: string }[];
  modelFor(reportConfig: unknown): { titles?: Record<string, string> };
  available(key: string, cid: string): boolean;
  isOn(model: unknown, key: string, sid?: string): boolean;
  order(model: unknown, sid?: string): string[];
  offParts(model: unknown, cid: string, sid?: string): string[];
  label(key: string, cid: string): string;
  // The reflections' wording, edited on the page (report-one-words.js, report-one-copy.js).
  wordingOf(model: unknown, key: string): any;
  setWording(model: unknown, key: string, wording: unknown): any;
  normalize(model: unknown): any;
  forConfig(reportConfig: unknown): any;
  // Members the Reports page uses (page-reports.js).
  SETUPS: any[];
  PARTS: Record<string, any>;
  PINNED: string;
  GROUPS: any[];
  groupOf(key: string): number;
  canMove(key: string, model: unknown): boolean;
  clearStudent(model: unknown, sid: string): any;
  docks(model: unknown): any;
  exceptions(model: unknown, csid: string): number;
  fromSetup(id: string): any;
  move(model: unknown, key: string, to: number): any;
  optionsFor(model: unknown, key: string, cid: string): any[];
  removedOf(model: unknown, key: string, sid: string): any[];
  rowsOf(model: unknown, key: string, cid: string, student: unknown, ctx: unknown): any[];
  setOn(model: unknown, key: string, on: boolean, scope: unknown): any;
  setRemoved(model: unknown, key: string, rowKey: string, on: boolean, scope: unknown): any;
  setRemovedAll(model: unknown, key: string, keys: unknown[], scope: unknown): any;
  setTitle(model: unknown, key: string, text: string): any;
  layoutWith(model: unknown): any;
  readSaved(reportConfig: unknown): any;
  setOption(model: unknown, part: string, option: string, value: unknown): any;
};

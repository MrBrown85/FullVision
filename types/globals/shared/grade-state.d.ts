// What shared/grade-state.js sets for other files to use, as the type check sees it.
// The grade state (shared/grade-state.js, not checked yet). Only the members
// the checked data files use are typed.
declare var GradeState: {
  RETURNED: string;
  DRAFT: string;
  holds(klass: unknown): boolean;
  stateOf(cid: string, sid: string, aid: string): string | null;
  copyOf(grade: unknown): unknown;
  sameCopy(a: unknown, b: unknown): boolean;
  partInUse(copy: unknown, scoring: unknown): unknown;
  returnNGraded(...args: any[]): any;
  draftsSentence(...args: any[]): any;
  returnQuestion(...args: any[]): any;
  returnTogether(...args: any[]): any;
  afterSave(...args: any[]): any;
  draftsIn(...args: any[]): any;
  draftNames(...args: any[]): any;
  draftsReturned(...args: any[]): any;
  studentPrevious(...args: any[]): any;
  heldNote(...args: any[]): any;
  // Read by shared/data.js.
  afterNote(...args: any[]): any;
  draftsWaiting(...args: any[]): any;
  afterSettingChange(...args: any[]): any;
  afterWrite(...args: any[]): any;
  afterReturn(...args: any[]): any;
  returnedScores(...args: any[]): any;
  returnedCheckIds(...args: any[]): any;
  afterMove(...args: any[]): any;
};

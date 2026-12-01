// Globals for the rec-form slice (docs/plans/audio-submissions-plan.md). Declared here, read through types/globals.d.ts.
declare var AssignFormRec: {
  seed(saved: any, out: any): any;
  set(field: string, value: string, w: any): boolean;
  rows(list: string[], cid: string, w: any, collab: string): string[];
  peekOwns(w: any): boolean;
  peekHtml(w: any): string;
  forSave(w: any): any;
  rowKeys(w: any, now: any, demo: boolean, cid?: string, aid?: string): Record<string, unknown>;
  REC_KEYS: string[];
  TOG_KEYS: string[];
};

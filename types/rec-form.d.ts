// Globals for the rec-form slice (docs/plans/audio-submissions-plan.md). Declared here, read through types/globals.d.ts.
declare var AssignFormRec: {
  seed(saved: any, out: any): any;
  togOn(w: any): boolean;
  kindsLive(): boolean;
  forSave(w: any): any;
  save(cid: string, aid: string, w: any): void;
  rowKeys(w: any, now: any, demo: boolean, cid?: string, aid?: string): Record<string, unknown>;
  REC_KEYS: string[];
  TOG_KEYS: string[];
  KIND_KEYS: string[];
};

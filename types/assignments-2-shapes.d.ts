// Shapes for the grader's notes and queue parts and the Assignments page's levels, ledger, form tips,
// collaboration and criterion-comment parts (teacher/assign-grader-notes.js, assign-grader-queue.js,
// assign-levels.js, assign-ledger.js, assign-form-tips.js, assign-collab.js, crit-comment.js), written so
// those files pass `tsc --strict`. The data getters are untyped, so the files cast what they read to
// these at the call site. Types only; no running code reads this.

/** A student's reflection on a returned piece (getStudentReflections), with the row's id and whether it waits for an answer. */
interface AssignReflection extends Omit<LpFeedbackRow, 'id'> {
  id: string;
  waiting?: boolean;
}

/** What answerReflection resolves with: a result word, and the saved row when it was answered. */
interface AssignReflectAnswer {
  result?: string;
  reflection?: AssignReflection;
}

/** What AssignGraderNotes asks the Assignments page for (configure). */
interface AssignGraderNotesHandover {
  pageState: GraderPageState;
  _addDocListener: (type: string, handler: (e: any) => void, options?: boolean | AddEventListenerOptions) => void;
  _graderReleasePage: (g: GraderState) => void;
  _checklistKey: (aid: string, sid: string, critId: string) => string;
  _checklistMode: () => string;
  _criterionLevelNow: (cid: string, aid: string, sid: string, crit: FvCriterion) => number;
  _criterionState: (cid: string, sid: string, aid: string, crit: FvCriterion) => GraderTagState;
  _graderNotesOpen: Set<string>;
  _hideChipTip: () => void;
  _isChecklistOpen: (aid: string, sid: string, critId: string) => boolean;
  _offerClearUndo: (cid: string, before: Record<string, FvScoreEntry[]>) => void;
  _pointsOverLimit: (text: string, max: number) => number | null;
  _refreshGraderChrome: () => void;
  _sayPointsCapped: (
    cid: string,
    sid: string,
    aid: string,
    typed: number,
    saved: number | null,
    max: number,
    prev: number | null,
  ) => void;
  _sixRubricOf: (cid: string, aid: string) => FvRubric | null;
  _sixScoreNow: (cid: string, sid: string, aid: string, crit: FvCriterion) => number;
  _tagScoreKeys: (cid: string, aid: string, tagId: string) => string[];
  _tagState: (cid: string, sid: string, aid: string, tagId: string) => GraderTagState;
  _writeSixScore: (cid: string, sid: string, aid: string, crit: FvCriterion, key: number) => void;
  getRubricCriterion: (aid: string, critId: string) => FvCriterion | null | undefined;
  render: () => void;
  _closedChecklists: Set<string>;
  _openChecklists: Set<string>;
}

// Shapes for the grader's notes and queue parts and the Assignments page's levels, ledger, form tips,
// collaboration and criterion-comment parts (teacher/assign-grader-notes.ts, assign-grader-queue.js,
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
  _addDocListener: {
    <K extends keyof DocumentEventMap>(
      type: K,
      handler: (e: DocumentEventMap[K]) => void,
      options?: boolean | AddEventListenerOptions,
    ): void;
    (type: string, handler: (e: Event) => void, options?: boolean | AddEventListenerOptions): void;
  };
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

/** What AssignGraderQueue asks the Assignments page for (configure). */
interface AssignGraderQueueHandover {
  RES_LINK_WORDS: Record<string, string>;
  _CLASS_RESULTS_ICON: string;
  _GRADER_MORE_ICON: string;
  _checklistMode: () => string;
  _isAdvancedRubric: (rubric: FvRubric | null | undefined) => boolean;
  editAssess: (aid: string) => void;
  openGrader: (
    cid: string,
    aid: string,
    sid: string,
    opts: { show?: string; overPage?: boolean; onClose?: (lastSid: string | null) => void },
  ) => void;
  pageState: AssignPageState;
  render: () => void;
  _workLineText: (cid: string, a: FvAssessment, sid: string, sub: GraderWorkSub | null) => string;
  _workShortName: (st: FvStudent | null | undefined) => string;
  _workStudent: (cid: string, sid: string | null | undefined) => FvStudent | null;
  _workSubOf: (cid: string, sid: string, aid: string) => GraderWorkSub | null;
}

/** What AssignLevels asks the Assignments page for (configure). */
interface AssignLevelsHandover {
  _criterionState: (cid: string, sid: string, aid: string, crit: FvCriterion) => GraderTagState;
  _setTagScore: (
    cid: string,
    sid: string,
    aid: string,
    tagId: string,
    value: CalcNumberish,
    mod?: CalcNumberish,
  ) => void;
  _tagScoreKeys: (cid: string, aid: string, tagId: string) => string[];
  _tagState: (cid: string, sid: string, aid: string, tagId: string) => GraderTagState;
  pageState: AssignPageState;
  render: () => void;
  _checksButtonHtml: (cid: string, aid: string, sid: string, crit: FvCriterion) => string;
  _isAdvancedRubric: (rubric: FvRubric | null | undefined) => boolean;
  _isChecklistOpen: (aid: string, sid: string, critId: string) => boolean;
  _refreshChecklistRow: (aid: string, sid: string, critId: string, focusButton: boolean) => void;
  _setEveryoneCount: (plan: AssignEveryonePlan, n: number) => string;
  _setEveryonePlan: (cid: string, aid: string) => AssignEveryonePlan;
  getRubricCriterion: (aid: string, critId: string) => FvCriterion | null | undefined;
  updateRubricRowUI: (row: HTMLElement, value: number) => void;
}

/** A grading row's state: its level and modifier, mixed when its competencies disagree, and the score keys it writes under. */
interface AssignRowScore extends AssignRowScoreState {
  tagIds: string[];
}

/** What AssignLedger asks the Assignments page for (configure). */
interface AssignLedgerHandover {
  _groupRows: Record<string, unknown>;
  pageState: AssignPageState;
  render: () => void;
  _assignmentCommentCount: (cid: string, sid: string, aid: string) => number;
  _groupRowFor: (aid: string, sid: string) => AssignGroupRow | null;
  _ledgerMembersHtml: (cid: string, aid: string, sid: string) => string;
  _ledgerStatusOrNoteHtml: (aid: string, sid: string, stStatus: string | null) => string;
  _overallCommentFieldHtml: (cid: string, aid: string, st: FvStudent, cls: string) => string;
  _returnMarkHtml: (cid: string, aid: string, sid: string) => string;
  _showFillUndo: (message: string, undo: () => void) => void;
  _statusLockAttrs: (aid: string, sid: string, key: string) => string;
  _workIconHtml: (cid: string, aid: string, st: FvStudent | null | undefined, known?: GraderWorkSub | null) => string;
  syncModRow: (row: AssignDataEl | null) => void;
}

/** What AssignFormTips asks the Assignments page for (configure). */
interface AssignFormTipsHandover {
  pageState: AssignPageState;
  _afAfterPause: (el: HTMLElement, show: () => void) => void;
  _byKeyboard: (e: FvDomEvent) => boolean;
  _compCounts: (cid: string, exceptId: string | null) => Record<string, number>;
  _getAssessmentCategoryId: (assessment: FvAssessment | null | undefined) => string;
  _holdsGrades: (cid: string) => boolean;
  _loadDibelsOnce: (cid: string) => void;
  _newFormHtml: (cid: string) => string;
  _refreshClassResultsSoon: () => void;
  _renderGrader: () => void;
  _returnShownIds: (cid: string) => string[];
  _seedReturns: (root: AssignReturnRoot) => void;
  _syncCodes: () => void;
  refreshLedgerSummary: (grid: AssignDataEl | null) => void;
  renderAssessToolbar: (cid: string) => { toolbarHtml: string };
  renderAssessmentList: (
    cid: string,
    assessments: FvAssessment[],
    allAssessments: FvAssessment[],
    students: FvStudent[],
    scores: Record<string, FvScoreEntry[]>,
    modules: FvSubject[],
    nums: Record<string, AssignCardNums>,
    shownIds: string[],
  ) => string;
  sortAssessmentsForList: (arr: FvAssessment[]) => FvAssessment[];
}

/** A pointer or focus event on the assessment form: its target is an element, and it may name the element it came from or went to. */
interface AssignTipEvent extends Event {
  target: HTMLElement;
  relatedTarget: Node | null;
}

/** What a hover tip shows: its markup, and whether it is the dark kind. */
interface AssignTipContent {
  html: string;
  dark: boolean;
}

/** A comment already written on the same criterion for another student or group, offered under an empty field (Same As). */
interface CritReuse {
  who: string;
  text: string;
}

/** A line under a criterion's comment for one member alone (rubric_score.own_comment). */
interface CritOwnLine {
  sid: string;
  text: string;
}

/** The criterion comment field while it is open (crit-comment.js _critCommentState). */
interface CritCommentState {
  cid: string;
  sid: string;
  aid: string;
  critId: string;
  /** What was typed and not yet saved; null until the field is typed in. */
  draft: string | null;
  /** Each line for one student shown in the field, as typed, by student id. */
  own: Record<string, string>;
  reuse?: CritReuse[];
}

/* Shapes shared by batch L2-22 (the grader dialog, the grader keys, the Assignments inputs, Class Manager actions and points model). */

/** What assign-grader-dialog.js asks the Assignments page for (configure). */
export interface GraderDialogHandover {
  AC: typeof import('../../teacher/assign-collab.js').AssignCollab;
  _SHOW_LABELS: typeof import('../../teacher/assign-returns.js').AssignReturns._SHOW_LABELS;
  _focusGraderPoints: typeof import('../../teacher/assign-focus.js').AssignFocus._focusGraderPoints;
  _graderKeydown: typeof import('../../teacher/assign-grader-keys.js').AssignGraderKeys._graderKeydown;
  _handleBlur: typeof import('../../teacher/assign-inputs.js').AssignInputs._handleBlur;
  _handleChange: typeof import('../../teacher/assign-inputs.js').AssignInputs._handleChange;
  _handleFocus: typeof import('../../teacher/assign-inputs.js').AssignInputs._handleFocus;
  _handleInput: typeof import('../../teacher/assign-inputs.js').AssignInputs._handleInput;
  _handleMouseOut: typeof import('../../teacher/assign-drag-events.js').AssignDragEvents._handleMouseOut;
  _handleMouseOver: typeof import('../../teacher/assign-drag-events.js').AssignDragEvents._handleMouseOver;
  _handlePointerDown: typeof import('../../teacher/assign-drag-events.js').AssignDragEvents._handlePointerDown;
  _hideChipTip: typeof import('../../teacher/assign-form-tips.js').AssignFormTips._hideChipTip;
  _loadDibelsOnce: typeof import('../../teacher/assign-dibels.js').AssignDibels._loadDibelsOnce;
  _queuePrintMarks: typeof import('../../teacher/assign-rubric-grading.js').AssignRubricGrading._queuePrintMarks;
  pageState: GraderPageState;
  render: typeof import('../../teacher/assign-form-tips.js').AssignFormTips.render;
  stepFocusStudent: typeof import('../../teacher/assign-focus.js').AssignFocus.stepFocusStudent;
  _addDocListener: <E extends Event>(
    type: string,
    handler: (e: E) => void,
    options?: boolean | AddEventListenerOptions,
  ) => void;
  _graderAddWorkFiles: typeof import('../../teacher/assign-grader-work.js').AssignGraderWork._graderAddWorkFiles;
  _graderAfterEvent: typeof import('../../teacher/assign-grader-notes.js').AssignGraderNotes._graderAfterEvent;
  _graderCaughtReturn: typeof import('../../teacher/assign-grader-parts.js').AssignGraderParts._graderCaughtReturn;
  _graderGroupAction: typeof import('../../teacher/assign-grader-parts.js').AssignGraderParts._graderGroupAction;
  _graderQueueOf: typeof import('../../teacher/assign-grader-parts.js').AssignGraderParts._graderQueueOf;
  _graderReflectAction: typeof import('../../teacher/assign-grader-notes.js').AssignGraderNotes._graderReflectAction;
  _graderReturn: typeof import('../../teacher/assign-returns.js').AssignReturns._graderReturn;
  _graderReturnAll: typeof import('../../teacher/assign-returns.js').AssignReturns._graderReturnAll;
  _graderReturnNext: typeof import('../../teacher/assign-returns.js').AssignReturns._graderReturnNext;
  _graderRevisionAction: typeof import('../../teacher/assign-revisions.js').AssignRevisions._graderRevisionAction;
  _graderSetShow: typeof import('../../teacher/assign-returns.js').AssignReturns._graderSetShow;
  _graderWorkAction: typeof import('../../teacher/assign-grader-work.js').AssignGraderWork._graderWorkAction;
  _graderWorkEnlarge: typeof import('../../teacher/assign-grader-work.js').AssignGraderWork._graderWorkEnlarge;
  _handleClick: (e: FvDomEvent<MouseEvent>) => void;
  _handleKeydown: (e: FvDomEvent<KeyboardEvent> & { target: AssignDataInput }) => void;
  _refreshGraderChrome: typeof import('../../teacher/assign-grader-parts.js').AssignGraderParts._refreshGraderChrome;
  _reportNotePreview: typeof import('../../teacher/assign-grader-notes.js').AssignGraderNotes._reportNotePreview;
  _saveReportNote: typeof import('../../teacher/assign-grader-notes.js').AssignGraderNotes._saveReportNote;
  closeGrader: typeof import('../../teacher/assign-grader-notes.js').AssignGraderNotes.closeGrader;
}

/** What assign-grader-keys.js asks the Assignments page for (configure). */
export interface GraderKeysHandover {
  _focusGraderPoints: typeof import('../../teacher/assign-focus.js').AssignFocus._focusGraderPoints;
  _scrollIntoViewIfNeeded: typeof import('../../teacher/assign-focus.js').AssignFocus._scrollIntoViewIfNeeded;
  pageState: GraderPageState;
  stepFocusStudent: typeof import('../../teacher/assign-focus.js').AssignFocus.stepFocusStudent;
  _drawGraderHead: typeof import('../../teacher/assign-grader-parts.js').AssignGraderParts._drawGraderHead;
  _drawGraderPanel: typeof import('../../teacher/assign-grader-parts.js').AssignGraderParts._drawGraderPanel;
  _drawGraderToolbar: typeof import('../../teacher/assign-grader-parts.js').AssignGraderParts._drawGraderToolbar;
  _drawGraderWork: typeof import('../../teacher/assign-grader-work.js').AssignGraderWork._drawGraderWork;
  _graderAid: typeof import('../../teacher/assign-grader-notes.js').AssignGraderNotes._graderAid;
  _graderForgetDrawn: typeof import('../../teacher/assign-grader-work.js').AssignGraderWork._graderForgetDrawn;
  _graderGroupView: typeof import('../../teacher/assign-grader-parts.js').AssignGraderParts._graderGroupView;
  _graderPart: typeof import('../../teacher/assign-grader-parts.js').AssignGraderParts._graderPart;
  _graderReturnNext: typeof import('../../teacher/assign-returns.js').AssignReturns._graderReturnNext;
  _graderRoot: typeof import('../../teacher/assign-grader-notes.js').AssignGraderNotes._graderRoot;
  _graderSetLevel: typeof import('../../teacher/assign-grader-notes.js').AssignGraderNotes._graderSetLevel;
  _graderSetMod: typeof import('../../teacher/assign-grader-notes.js').AssignGraderNotes._graderSetMod;
  _graderSetTagLevel: typeof import('../../teacher/assign-grader-notes.js').AssignGraderNotes._graderSetTagLevel;
  _graderSetTagMod: typeof import('../../teacher/assign-grader-notes.js').AssignGraderNotes._graderSetTagMod;
  _graderShellHtml: typeof import('../../teacher/assign-grader-parts.js').AssignGraderParts._graderShellHtml;
  _graderWorkShellHtml: typeof import('../../teacher/assign-grader-work.js').AssignGraderWork._graderWorkShellHtml;
  _graderWorkStudentChanged: typeof import('../../teacher/assign-grader-work.js').AssignGraderWork._graderWorkStudentChanged;
  _refreshGraderChrome: typeof import('../../teacher/assign-grader-parts.js').AssignGraderParts._refreshGraderChrome;
  _refreshGraderReflection: typeof import('../../teacher/assign-grader-notes.js').AssignGraderNotes._refreshGraderReflection;
  closeGrader: typeof import('../../teacher/assign-grader-notes.js').AssignGraderNotes.closeGrader;
}

/** What assign-inputs.js asks the Assignments page for (configure). */
export interface InputsHandover {
  _copyFromChanged: typeof import('../../teacher/assign-copy-class.js').AssignCopyClass._copyFromChanged;
  _formResFiles: typeof import('../../teacher/assign-form-work.js').AssignFormWork._formResFiles;
  _hideChipTip: typeof import('../../teacher/assign-form-tips.js').AssignFormTips._hideChipTip;
  _setFormWorkUntil: typeof import('../../teacher/assign-form-work.js').AssignFormWork._setFormWorkUntil;
  _setModuleDraggable: typeof import('../../teacher/assign-modules.js').AssignModules._setModuleDraggable;
  _showChipTip: typeof import('../../teacher/assign-form-tips.js').AssignFormTips._showChipTip;
  _syncCodes: typeof import('../../teacher/assign-copy-class-view.js').AssignCopyClassView._syncCodes;
  _tickGroup: typeof import('../../teacher/assign-form-tips.js').AssignFormTips._tickGroup;
  autoSetDueDate: typeof import('../../teacher/assign-form-helpers.js').AssignFormHelpers.autoSetDueDate;
  onRubricSelect: typeof import('../../teacher/assign-form-checks.js').AssignFormChecks.onRubricSelect;
  onTagChange: typeof import('../../teacher/assign-crud.js').AssignCrud.onTagChange;
  pageState: AssignPageState;
  setAssessSearch: typeof import('../../teacher/assign-cards.js').AssignCards.setAssessSearch;
  updateModuleName: typeof import('../../teacher/assign-modules.js').AssignModules.updateModuleName;
  _attachWorkFiles: typeof import('../../teacher/assign-grader-queue.js').AssignGraderQueue._attachWorkFiles;
  _commitDibelsField: typeof import('../../teacher/assign-dibels.js').AssignDibels._commitDibelsField;
  _graderAid: typeof import('../../teacher/assign-grader-notes.js').AssignGraderNotes._graderAid;
  _graderCommitPoints: typeof import('../../teacher/assign-grader-notes.js').AssignGraderNotes._graderCommitPoints;
  _graderCriterion: typeof import('../../teacher/assign-grader-notes.js').AssignGraderNotes._graderCriterion;
  _queueOverallComment: typeof import('../../teacher/assign-rubric-grading.js').AssignRubricGrading._queueOverallComment;
  _saveOverallComment: typeof import('../../teacher/assign-rubric-grading.js').AssignRubricGrading._saveOverallComment;
  collabToggleStudent: (sid: string, checked?: boolean) => void;
  commitPointsScore: typeof import('../../teacher/assign-ledger.js').AssignLedger.commitPointsScore;
  getRubricCriterion: typeof import('../../teacher/assign-rubric-grading.js').AssignRubricGrading.getRubricCriterion;
  livePointsUpdate: typeof import('../../teacher/assign-ledger.js').AssignLedger.livePointsUpdate;
  switchCourse: (cid: string) => Promise<void>;
}

/** What openGrader is given besides the piece: where it opened from, what to show, and what follows. */
export interface OpenGraderOpts {
  show?: string;
  overPage?: boolean;
  onClose?: (lastSid: string | null) => void;
  studentIds?: string[];
  queue?: GraderQueueItem[] | null;
  [field: string]: unknown;
}

/** What an input, change, focus or blur lands on in the Assignments page: a box with its data attributes (an input, or a comment box). */
export type InputsTarget = AssignDataInput & AssignDataTextarea & DibelsFieldInput;

/** A points-to-proficiency scale as Class Settings' numbers read it: where each level starts, what each step counts as (keyed '1', '2-', '3+'), and renamed levels. */
export interface ModelScale {
  boundaries?: import('./L1-14.js').PtsBoundary[];
  percents?: Record<string, number | string | null | undefined>;
  labels?: unknown;
}

/** What CmPtsModel.edit answers: the draft with the change, or { back: true } to leave the box as it is, or the sentence to show. */
export interface PtsEditResult {
  scale?: ModelScale;
  back?: boolean;
  error?: string;
}

/** One student whose letter a scale would change (CmPtsModel.gradeEffects). */
export interface PtsGradeMove {
  name: string;
  from: string;
  to: string;
}

/** The class's saved scale, whole: what calc.js runs a grade under (getGradingScale). */
export type FullScale = ReturnType<typeof import('../../shared/data-courses-terms.js').getGradingScale>;

/** What cm-class-actions.js asks Class Settings for (configure). */
export interface CmClassActionsHandover {
  blockChipSelect: typeof import('../../teacher/cm-other-classes.js').CmOtherClasses.blockChipSelect;
  blockOtherInput: typeof import('../../teacher/cm-other-classes.js').CmOtherClasses.blockOtherInput;
  blockPickerHtml: typeof import('../../teacher/cm-other-classes.js').CmOtherClasses.blockPickerHtml;
  readBlockPicker: typeof import('../../teacher/cm-other-classes.js').CmOtherClasses.readBlockPicker;
  renderClassManager: typeof import('../../teacher/cm-other-classes.js').CmOtherClasses.renderClassManager;
  state: CmState;
  _cmPhotosBeforeDelete: typeof import('../../teacher/cm-withdrawn.js').CmWithdrawn._cmPhotosBeforeDelete;
}

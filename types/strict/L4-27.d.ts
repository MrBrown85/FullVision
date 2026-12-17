/* Shapes for batch L4-27 (Class Settings' event dispatcher). */

type CmState = import('../../teacher/dash-class-manager.js').CmState;

/** What cm-dispatch.js asks Class Settings for (configure, called in two parts). */
export interface CmDispatchHandover {
  _cmCloseRosterPicker: typeof import('../../teacher/cm-students.js').CmStudents._cmCloseRosterPicker;
  _cmRosterKeydown: typeof import('../../teacher/cm-students.js').CmStudents._cmRosterKeydown;
  _cmShownTabs: typeof import('../../teacher/cm-other-classes.js').CmOtherClasses._cmShownTabs;
  _cmTabShown: typeof import('../../teacher/cm-other-classes.js').CmOtherClasses._cmTabShown;
  _cwRailSync: typeof import('../../teacher/cm-wizard.js').CmWizard._cwRailSync;
  blockChipSelect: typeof import('../../teacher/cm-other-classes.js').CmOtherClasses.blockChipSelect;
  blockOtherInput: typeof import('../../teacher/cm-other-classes.js').CmOtherClasses.blockOtherInput;
  closeClassManager: typeof import('../../teacher/cm-other-classes.js').CmOtherClasses.closeClassManager;
  cmAddCompGroup: typeof import('../../teacher/cm-curriculum.js').CmCurriculum.cmAddCompGroup;
  cmAddStd: typeof import('../../teacher/cm-curriculum.js').CmCurriculum.cmAddStd;
  cmAddSubject: typeof import('../../teacher/cm-curriculum.js').CmCurriculum.cmAddSubject;
  cmBcPointsScale: typeof import('../../teacher/cm-grading.js').CmGrading.cmBcPointsScale;
  cmCancelImport: typeof import('../../teacher/cm-guardians.js').CmGuardians.cmCancelImport;
  cmCatAdd: typeof import('../../teacher/cm-edit-actions.js').CmEditActions.cmCatAdd;
  cmCatAssignUncategorized: typeof import('../../teacher/cm-edit-actions.js').CmEditActions.cmCatAssignUncategorized;
  cmCatDelete: typeof import('../../teacher/cm-edit-actions.js').CmEditActions.cmCatDelete;
  cmCatMode: typeof import('../../teacher/cm-edit-actions.js').CmEditActions.cmCatMode;
  cmCatMoveCancel: typeof import('../../teacher/cm-edit-actions.js').CmEditActions.cmCatMoveCancel;
  cmCatMoveDelete: typeof import('../../teacher/cm-edit-actions.js').CmEditActions.cmCatMoveDelete;
  cmCatNameLive: typeof import('../../teacher/cm-edit-actions.js').CmEditActions.cmCatNameLive;
  cmCatNoticeDone: typeof import('../../teacher/cm-edit-actions.js').CmEditActions.cmCatNoticeDone;
  cmCatSave: typeof import('../../teacher/cm-edit-actions.js').CmEditActions.cmCatSave;
  cmCatWeightLive: typeof import('../../teacher/cm-edit-actions.js').CmEditActions.cmCatWeightLive;
  cmCheckStudent: typeof import('../../teacher/cm-grading.js').CmGrading.cmCheckStudent;
  cmChooseRosterFile: typeof import('../../teacher/cm-roster-import.js').CmRosterImport.cmChooseRosterFile;
  cmCloseAddStudent: typeof import('../../teacher/cm-students.js').CmStudents.cmCloseAddStudent;
  cmCloseImportDone: typeof import('../../teacher/cm-roster-import.js').CmRosterImport.cmCloseImportDone;
  cmCloseImportFormat: typeof import('../../teacher/cm-roster-import.js').CmRosterImport.cmCloseImportFormat;
  cmCompCSV: typeof import('../../teacher/cm-curriculum.js').CmCurriculum.cmCompCSV;
  cmCompExport: typeof import('../../teacher/cm-curriculum.js').CmCurriculum.cmCompExport;
  cmCompImport: typeof import('../../teacher/cm-curriculum.js').CmCurriculum.cmCompImport;
  cmCompMove: typeof import('../../teacher/cm-curriculum.js').CmCurriculum.cmCompMove;
  cmCompRemoveSelected: typeof import('../../teacher/cm-curriculum.js').CmCurriculum.cmCompRemoveSelected;
  cmCompSelectAll: typeof import('../../teacher/cm-curriculum.js').CmCurriculum.cmCompSelectAll;
  cmCompSelectDone: typeof import('../../teacher/cm-curriculum.js').CmCurriculum.cmCompSelectDone;
  cmCompSelectStart: typeof import('../../teacher/cm-curriculum.js').CmCurriculum.cmCompSelectStart;
  cmCompToggle: typeof import('../../teacher/cm-curriculum.js').CmCurriculum.cmCompToggle;
  cmConfirmImport: typeof import('../../teacher/cm-guardians.js').CmGuardians.cmConfirmImport;
  cmDeleteCompGroup: typeof import('../../teacher/cm-curriculum.js').CmCurriculum.cmDeleteCompGroup;
  cmDeleteCourse: typeof import('../../teacher/cm-class-actions.js').CmClassActions.cmDeleteCourse;
  cmDeleteSubject: typeof import('../../teacher/cm-curriculum.js').CmCurriculum.cmDeleteSubject;
  cmDownloadBackup: typeof import('../../teacher/cm-class-actions.js').CmClassActions.cmDownloadBackup;
  cmDuplicateCourse: typeof import('../../teacher/cm-class-actions.js').CmClassActions.cmDuplicateCourse;
  cmFolderCountChoice: typeof import('../../teacher/cm-grading.js').CmGrading.cmFolderCountChoice;
  cmHandleCSV: typeof import('../../teacher/cm-guardians.js').CmGuardians.cmHandleCSV;
  cmImportChooseNames: typeof import('../../teacher/cm-guardians.js').CmGuardians.cmImportChooseNames;
  cmImportDateOrder: typeof import('../../teacher/cm-guardians.js').CmGuardians.cmImportDateOrder;
  cmImportFix: typeof import('../../teacher/cm-guardians.js').CmGuardians.cmImportFix;
  cmImportMap: typeof import('../../teacher/cm-guardians.js').CmGuardians.cmImportMap;
  cmImportPick: typeof import('../../teacher/cm-guardians.js').CmGuardians.cmImportPick;
  cmImportRoster: typeof import('../../teacher/cm-roster-import.js').CmRosterImport.cmImportRoster;
  cmImportShowAll: typeof import('../../teacher/cm-guardians.js').CmGuardians.cmImportShowAll;
  cmImportShowBlanks: typeof import('../../teacher/cm-roster-import.js').CmRosterImport.cmImportShowBlanks;
  cmImportShowColumns: typeof import('../../teacher/cm-guardians.js').CmGuardians.cmImportShowColumns;
  cmImportToggle: typeof import('../../teacher/cm-guardians.js').CmGuardians.cmImportToggle;
  cmImportToggleAll: typeof import('../../teacher/cm-guardians.js').CmGuardians.cmImportToggleAll;
  cmMatchPointsScale: typeof import('../../teacher/cm-grading.js').CmGrading.cmMatchPointsScale;
  cmOpenDemoMode: typeof import('../../teacher/cm-other-classes.js').CmOtherClasses.cmOpenDemoMode;
  cmOpenGradebook: typeof import('../../teacher/cm-other-classes.js').CmOtherClasses.cmOpenGradebook;
  cmOpenGroupColorPop: typeof import('../../teacher/cm-curriculum.js').CmCurriculum.cmOpenGroupColorPop;
  cmOpenSetupCopy: typeof import('../../teacher/cm-edit-actions.js').CmEditActions.cmOpenSetupCopy;
  cmOpenStudentPage: typeof import('../../teacher/cm-students.js').CmStudents.cmOpenStudentPage;
  cmPickColor: typeof import('../../teacher/cm-curriculum.js').CmCurriculum.cmPickColor;
  cmPtsLive: typeof import('../../teacher/cm-grading.js').CmGrading.cmPtsLive;
  cmRemoveStudent: typeof import('../../teacher/cm-students.js').CmStudents.cmRemoveStudent;
  cmResetPointsScale: typeof import('../../teacher/cm-grading.js').CmGrading.cmResetPointsScale;
  cmRestoreBackup: typeof import('../../teacher/cm-class-actions.js').CmClassActions.cmRestoreBackup;
  cmRosterDesigAdd: typeof import('../../teacher/cm-students.js').CmStudents.cmRosterDesigAdd;
  cmRosterDesigOpen: typeof import('../../teacher/cm-students.js').CmStudents.cmRosterDesigOpen;
  cmRosterDesigRemove: typeof import('../../teacher/cm-students.js').CmStudents.cmRosterDesigRemove;
  cmRosterEll: typeof import('../../teacher/cm-students.js').CmStudents.cmRosterEll;
  cmRosterField: typeof import('../../teacher/cm-students.js').CmStudents.cmRosterField;
  cmRosterSearch: typeof import('../../teacher/cm-students.js').CmStudents.cmRosterSearch;
  cmRosterSort: typeof import('../../teacher/cm-students.js').CmStudents.cmRosterSort;
  cmRoundPercentSelect: typeof import('../../teacher/cm-grading.js').CmGrading.cmRoundPercentSelect;
  cmSaveDecay: typeof import('../../teacher/cm-edit-actions.js').CmEditActions.cmSaveDecay;
  cmSavePointsScale: typeof import('../../teacher/cm-grading.js').CmGrading.cmSavePointsScale;
  cmSaveStudent: typeof import('../../teacher/cm-students.js').CmStudents.cmSaveStudent;
  cmSetCalcMethod: typeof import('../../teacher/cm-edit-actions.js').CmEditActions.cmSetCalcMethod;
  cmSetCoursesCountEqually: typeof import('../../teacher/cm-edit-actions.js').CmEditActions.cmSetCoursesCountEqually;
  cmSetFolderCountsAsOne: typeof import('../../teacher/cm-edit-actions.js').CmEditActions.cmSetFolderCountsAsOne;
  cmSetFoldersCountAsOne: typeof import('../../teacher/cm-edit-actions.js').CmEditActions.cmSetFoldersCountAsOne;
  cmSetGradingSystem: typeof import('../../teacher/cm-edit-actions.js').CmEditActions.cmSetGradingSystem;
  cmSetLevelOrder: typeof import('../../teacher/cm-edit-actions.js').CmEditActions.cmSetLevelOrder;
  cmSetRecentLimit: typeof import('../../teacher/cm-edit-actions.js').CmEditActions.cmSetRecentLimit;
  cmSetRoundPercent: typeof import('../../teacher/cm-edit-actions.js').CmEditActions.cmSetRoundPercent;
  cmSetTab: typeof import('../../teacher/cm-other-classes.js').CmOtherClasses.cmSetTab;
  cmShowAddStudent: typeof import('../../teacher/cm-students.js').CmStudents.cmShowAddStudent;
  cmToggleArchive: typeof import('../../teacher/cm-class-actions.js').CmClassActions.cmToggleArchive;
  cmToggleColorPalette: typeof import('../../teacher/cm-curriculum.js').CmCurriculum.cmToggleColorPalette;
  cmUndoImport: typeof import('../../teacher/cm-roster-import.js').CmRosterImport.cmUndoImport;
  cmUpdateCompGroupName: typeof import('../../teacher/cm-curriculum.js').CmCurriculum.cmUpdateCompGroupName;
  cmUpdateDecay: typeof import('../../teacher/cm-edit-actions.js').CmEditActions.cmUpdateDecay;
  /** cm-edit-actions.js says `value: string`, but its own comment says a cleared optional field arrives as null (the late work policy); a method, so the narrower function still fits. */
  cmUpdateField(field: string, value: string | null, inputEl?: HTMLInputElement | null): void;
  cmUpdateStdColor: typeof import('../../teacher/cm-curriculum.js').CmCurriculum.cmUpdateStdColor;
  cmUpdateStdGroup: typeof import('../../teacher/cm-curriculum.js').CmCurriculum.cmUpdateStdGroup;
  cmUpdateStdName: typeof import('../../teacher/cm-curriculum.js').CmCurriculum.cmUpdateStdName;
  cmUpdateStdSubject: typeof import('../../teacher/cm-curriculum.js').CmCurriculum.cmUpdateStdSubject;
  cmUpdateSubjectColor: typeof import('../../teacher/cm-curriculum.js').CmCurriculum.cmUpdateSubjectColor;
  cmUpdateSubjectName: typeof import('../../teacher/cm-curriculum.js').CmCurriculum.cmUpdateSubjectName;
  cwCompToggle: typeof import('../../teacher/cm-wizard.js').CmWizard.cwCompToggle;
  cwFindInput: typeof import('../../teacher/cm-wizard.js').CmWizard.cwFindInput;
  cwFinishCreate: typeof import('../../teacher/cm-wizard.js').CmWizard.cwFinishCreate;
  cwFolderSet: typeof import('../../teacher/cm-wizard.js').CmWizard.cwFolderSet;
  cwGoBack: typeof import('../../teacher/cm-wizard.js').CmWizard.cwGoBack;
  cwGoToStep2: typeof import('../../teacher/cm-wizard.js').CmWizard.cwGoToStep2;
  cwNameInput: typeof import('../../teacher/cm-wizard.js').CmWizard.cwNameInput;
  cwOpenRow: typeof import('../../teacher/cm-wizard.js').CmWizard.cwOpenRow;
  cwSelectGrade: typeof import('../../teacher/cm-wizard.js').CmWizard.cwSelectGrade;
  cwSkipToCustom: typeof import('../../teacher/cm-wizard.js').CmWizard.cwSkipToCustom;
  cwToggleCourse: typeof import('../../teacher/cm-wizard.js').CmWizard.cwToggleCourse;
  cwTogglePreset: typeof import('../../teacher/cm-wizard.js').CmWizard.cwTogglePreset;
  openClassManager: typeof import('../../teacher/cm-other-classes.js').CmOtherClasses.openClassManager;
  readBlockPicker: typeof import('../../teacher/cm-other-classes.js').CmOtherClasses.readBlockPicker;
  renderClassManager: typeof import('../../teacher/cm-other-classes.js').CmOtherClasses.renderClassManager;
  state: CmState;
  _cmCloseStdMenus: typeof import('../../teacher/cm-competency-edit.js').CmCompetencyEdit._cmCloseStdMenus;
  cmAddTag: typeof import('../../teacher/cm-competency-edit.js').CmCompetencyEdit.cmAddTag;
  cmCancelCreate: () => void;
  cmCompReviewApply: typeof import('../../teacher/cm-competency-import.js').CmCompetencyImport.cmCompReviewApply;
  cmCompReviewCancel: typeof import('../../teacher/cm-competency-import.js').CmCompetencyImport.cmCompReviewCancel;
  cmCompReviewPick: typeof import('../../teacher/cm-competency-import.js').CmCompetencyImport.cmCompReviewPick;
  cmCompReviewShowSame: typeof import('../../teacher/cm-competency-import.js').CmCompetencyImport.cmCompReviewShowSame;
  cmCompReviewToggle: typeof import('../../teacher/cm-competency-import.js').CmCompetencyImport.cmCompReviewToggle;
  cmCreateToggle: (btn: HTMLElement, containerId: string) => void;
  cmDeleteStd: typeof import('../../teacher/cm-competency-edit.js').CmCompetencyEdit.cmDeleteStd;
  cmDeleteTag: typeof import('../../teacher/cm-competency-edit.js').CmCompetencyEdit.cmDeleteTag;
  cmDeleteWithdrawn: typeof import('../../teacher/cm-withdrawn.js').CmWithdrawn.cmDeleteWithdrawn;
  cmIcanAdd: typeof import('../../teacher/cm-competency-edit.js').CmCompetencyEdit.cmIcanAdd;
  cmIcanDelete: typeof import('../../teacher/cm-competency-edit.js').CmCompetencyEdit.cmIcanDelete;
  cmIcanEdit: typeof import('../../teacher/cm-competency-edit.js').CmCompetencyEdit.cmIcanEdit;
  cmLevelsCancel: typeof import('../../teacher/cm-competency-edit.js').CmCompetencyEdit.cmLevelsCancel;
  cmLevelsDraft: typeof import('../../teacher/cm-competency-edit.js').CmCompetencyEdit.cmLevelsDraft;
  cmLevelsEdit: typeof import('../../teacher/cm-competency-edit.js').CmCompetencyEdit.cmLevelsEdit;
  cmLevelsSave: typeof import('../../teacher/cm-competency-edit.js').CmCompetencyEdit.cmLevelsSave;
  cmReenrolStudent: typeof import('../../teacher/cm-withdrawn.js').CmWithdrawn.cmReenrolStudent;
  cmRelinkCancel: typeof import('../../teacher/cm-relink.js').CmRelink.cmRelinkCancel;
  cmRelinkNext: typeof import('../../teacher/cm-relink.js').CmRelink.cmRelinkNext;
  cmSelectClass: (cid: string) => void;
  cmStartCreate: () => void;
  cmStartRelink: typeof import('../../teacher/cm-relink.js').CmRelink.cmStartRelink;
  cmStdCodeLive: typeof import('../../teacher/cm-competency-edit.js').CmCompetencyEdit.cmStdCodeLive;
  cmStdEditWording: typeof import('../../teacher/cm-competency-edit.js').CmCompetencyEdit.cmStdEditWording;
  cmStdFinishWording: typeof import('../../teacher/cm-competency-edit.js').CmCompetencyEdit.cmStdFinishWording;
  cmStdLabelLive: typeof import('../../teacher/cm-competency-edit.js').CmCompetencyEdit.cmStdLabelLive;
  cmStdRestoreWording: typeof import('../../teacher/cm-competency-edit.js').CmCompetencyEdit.cmStdRestoreWording;
  cmStdToggleMenu: typeof import('../../teacher/cm-competency-edit.js').CmCompetencyEdit.cmStdToggleMenu;
  cmToggleStdCard: typeof import('../../teacher/cm-competency-cards.js').CmCompetencyCards.cmToggleStdCard;
  cmToggleStdFolder: typeof import('../../teacher/cm-competency-cards.js').CmCompetencyCards.cmToggleStdFolder;
  cmUpdateStdCode: typeof import('../../teacher/cm-competency-edit.js').CmCompetencyEdit.cmUpdateStdCode;
  cmUpdateStdLabel: typeof import('../../teacher/cm-competency-edit.js').CmCompetencyEdit.cmUpdateStdLabel;
  cmUpdateTagLabel: typeof import('../../teacher/cm-competency-edit.js').CmCompetencyEdit.cmUpdateTagLabel;
  cmUpdateTagText: typeof import('../../teacher/cm-competency-edit.js').CmCompetencyEdit.cmUpdateTagText;
  cwGradeInput: (value: string) => void;
}

/** The second configure call: the three the terms and help modules supply. */
export interface CmDispatchTermHandover {
  cmShowStdHelp: typeof import('../../teacher/cm-std-help.js').CmStdHelp.cmShowStdHelp;
  cmTermLive: typeof import('../../teacher/cm-terms.js').CmTerms.cmTermLive;
  cmTermSchool: typeof import('../../teacher/cm-terms.js').CmTerms.cmTermSchool;
}

/** Everything cm-dispatch.js holds, for labelling its variables. */
export type CmDispatchHost = CmDispatchHandover & CmDispatchTermHandover;

/** A roster box as cm-students.js draws it (its column and its student). */
export type RosterBox = Parameters<CmDispatchHost['cmRosterField']>[0];
/** A class card's More button, which has a parent element. */
export type StdMenuButton = Parameters<CmDispatchHost['cmStdToggleMenu']>[0];
/** A block picker's Other box, which names its picker. */
export type BlockPickerInput = Parameters<CmDispatchHost['blockOtherInput']>[0];
/** The control a Questionnaires change handler is given (an input or a select). */
export type QuestionnaireControl = Parameters<
  typeof import('../../teacher/cm-questionnaires.js').CmQuestionnaires.handleChange
>[0];
/** The kinds of change the roster import lists (cmImportToggle). */
export type ImportKind = Parameters<CmDispatchHost['cmImportToggle']>[0];

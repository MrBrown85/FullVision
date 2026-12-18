/* Shapes for batch L4-27 (Class Settings' event dispatcher). */

type CmState = import('../../teacher/dash-class-manager.ts').CmState;

/** What cm-dispatch.js asks Class Settings for (configure, called in two parts). */
export interface CmDispatchHandover {
  _cmCloseRosterPicker: typeof import('../../teacher/cm-students.ts').CmStudents._cmCloseRosterPicker;
  _cmRosterKeydown: typeof import('../../teacher/cm-students.ts').CmStudents._cmRosterKeydown;
  _cmShownTabs: typeof import('../../teacher/cm-other-classes.ts').CmOtherClasses._cmShownTabs;
  _cmTabShown: typeof import('../../teacher/cm-other-classes.ts').CmOtherClasses._cmTabShown;
  _cwRailSync: typeof import('../../teacher/cm-wizard.ts').CmWizard._cwRailSync;
  blockChipSelect: typeof import('../../teacher/cm-other-classes.ts').CmOtherClasses.blockChipSelect;
  blockOtherInput: typeof import('../../teacher/cm-other-classes.ts').CmOtherClasses.blockOtherInput;
  closeClassManager: typeof import('../../teacher/cm-other-classes.ts').CmOtherClasses.closeClassManager;
  cmAddCompGroup: typeof import('../../teacher/cm-curriculum.ts').CmCurriculum.cmAddCompGroup;
  cmAddStd: typeof import('../../teacher/cm-curriculum.ts').CmCurriculum.cmAddStd;
  cmAddSubject: typeof import('../../teacher/cm-curriculum.ts').CmCurriculum.cmAddSubject;
  cmBcPointsScale: typeof import('../../teacher/cm-grading.ts').CmGrading.cmBcPointsScale;
  cmCancelImport: typeof import('../../teacher/cm-guardians.ts').CmGuardians.cmCancelImport;
  cmCatAdd: typeof import('../../teacher/cm-edit-actions.ts').CmEditActions.cmCatAdd;
  cmCatAssignUncategorized: typeof import('../../teacher/cm-edit-actions.ts').CmEditActions.cmCatAssignUncategorized;
  cmCatDelete: typeof import('../../teacher/cm-edit-actions.ts').CmEditActions.cmCatDelete;
  cmCatMode: typeof import('../../teacher/cm-edit-actions.ts').CmEditActions.cmCatMode;
  cmCatMoveCancel: typeof import('../../teacher/cm-edit-actions.ts').CmEditActions.cmCatMoveCancel;
  cmCatMoveDelete: typeof import('../../teacher/cm-edit-actions.ts').CmEditActions.cmCatMoveDelete;
  cmCatNameLive: typeof import('../../teacher/cm-edit-actions.ts').CmEditActions.cmCatNameLive;
  cmCatNoticeDone: typeof import('../../teacher/cm-edit-actions.ts').CmEditActions.cmCatNoticeDone;
  cmCatSave: typeof import('../../teacher/cm-edit-actions.ts').CmEditActions.cmCatSave;
  cmCatWeightLive: typeof import('../../teacher/cm-edit-actions.ts').CmEditActions.cmCatWeightLive;
  cmCheckStudent: typeof import('../../teacher/cm-grading.ts').CmGrading.cmCheckStudent;
  cmChooseRosterFile: typeof import('../../teacher/cm-roster-import.ts').CmRosterImport.cmChooseRosterFile;
  cmCloseAddStudent: typeof import('../../teacher/cm-students.ts').CmStudents.cmCloseAddStudent;
  cmCloseImportDone: typeof import('../../teacher/cm-roster-import.ts').CmRosterImport.cmCloseImportDone;
  cmCloseImportFormat: typeof import('../../teacher/cm-roster-import.ts').CmRosterImport.cmCloseImportFormat;
  cmCompCSV: typeof import('../../teacher/cm-curriculum.ts').CmCurriculum.cmCompCSV;
  cmCompExport: typeof import('../../teacher/cm-curriculum.ts').CmCurriculum.cmCompExport;
  cmCompImport: typeof import('../../teacher/cm-curriculum.ts').CmCurriculum.cmCompImport;
  cmCompMove: typeof import('../../teacher/cm-curriculum.ts').CmCurriculum.cmCompMove;
  cmCompRemoveSelected: typeof import('../../teacher/cm-curriculum.ts').CmCurriculum.cmCompRemoveSelected;
  cmCompSelectAll: typeof import('../../teacher/cm-curriculum.ts').CmCurriculum.cmCompSelectAll;
  cmCompSelectDone: typeof import('../../teacher/cm-curriculum.ts').CmCurriculum.cmCompSelectDone;
  cmCompSelectStart: typeof import('../../teacher/cm-curriculum.ts').CmCurriculum.cmCompSelectStart;
  cmCompToggle: typeof import('../../teacher/cm-curriculum.ts').CmCurriculum.cmCompToggle;
  cmConfirmImport: typeof import('../../teacher/cm-guardians.ts').CmGuardians.cmConfirmImport;
  cmDeleteCompGroup: typeof import('../../teacher/cm-curriculum.ts').CmCurriculum.cmDeleteCompGroup;
  cmDeleteCourse: typeof import('../../teacher/cm-class-actions.ts').CmClassActions.cmDeleteCourse;
  cmDeleteSubject: typeof import('../../teacher/cm-curriculum.ts').CmCurriculum.cmDeleteSubject;
  cmDownloadBackup: typeof import('../../teacher/cm-class-actions.ts').CmClassActions.cmDownloadBackup;
  cmDuplicateCourse: typeof import('../../teacher/cm-class-actions.ts').CmClassActions.cmDuplicateCourse;
  cmFolderCountChoice: typeof import('../../teacher/cm-grading.ts').CmGrading.cmFolderCountChoice;
  cmHandleCSV: typeof import('../../teacher/cm-guardians.ts').CmGuardians.cmHandleCSV;
  cmImportChooseNames: typeof import('../../teacher/cm-guardians.ts').CmGuardians.cmImportChooseNames;
  cmImportDateOrder: typeof import('../../teacher/cm-guardians.ts').CmGuardians.cmImportDateOrder;
  cmImportFix: typeof import('../../teacher/cm-guardians.ts').CmGuardians.cmImportFix;
  cmImportMap: typeof import('../../teacher/cm-guardians.ts').CmGuardians.cmImportMap;
  cmImportPick: typeof import('../../teacher/cm-guardians.ts').CmGuardians.cmImportPick;
  cmImportRoster: typeof import('../../teacher/cm-roster-import.ts').CmRosterImport.cmImportRoster;
  cmImportShowAll: typeof import('../../teacher/cm-guardians.ts').CmGuardians.cmImportShowAll;
  cmImportShowBlanks: typeof import('../../teacher/cm-roster-import.ts').CmRosterImport.cmImportShowBlanks;
  cmImportShowColumns: typeof import('../../teacher/cm-guardians.ts').CmGuardians.cmImportShowColumns;
  cmImportToggle: typeof import('../../teacher/cm-guardians.ts').CmGuardians.cmImportToggle;
  cmImportToggleAll: typeof import('../../teacher/cm-guardians.ts').CmGuardians.cmImportToggleAll;
  cmMatchPointsScale: typeof import('../../teacher/cm-grading.ts').CmGrading.cmMatchPointsScale;
  cmOpenDemoMode: typeof import('../../teacher/cm-other-classes.ts').CmOtherClasses.cmOpenDemoMode;
  cmOpenGradebook: typeof import('../../teacher/cm-other-classes.ts').CmOtherClasses.cmOpenGradebook;
  cmOpenGroupColorPop: typeof import('../../teacher/cm-curriculum.ts').CmCurriculum.cmOpenGroupColorPop;
  cmOpenSetupCopy: typeof import('../../teacher/cm-edit-actions.ts').CmEditActions.cmOpenSetupCopy;
  cmOpenStudentPage: typeof import('../../teacher/cm-students.ts').CmStudents.cmOpenStudentPage;
  cmPickColor: typeof import('../../teacher/cm-curriculum.ts').CmCurriculum.cmPickColor;
  cmPtsLive: typeof import('../../teacher/cm-grading.ts').CmGrading.cmPtsLive;
  cmRemoveStudent: typeof import('../../teacher/cm-students.ts').CmStudents.cmRemoveStudent;
  cmResetPointsScale: typeof import('../../teacher/cm-grading.ts').CmGrading.cmResetPointsScale;
  cmRestoreBackup: typeof import('../../teacher/cm-class-actions.ts').CmClassActions.cmRestoreBackup;
  cmRosterDesigAdd: typeof import('../../teacher/cm-students.ts').CmStudents.cmRosterDesigAdd;
  cmRosterDesigOpen: typeof import('../../teacher/cm-students.ts').CmStudents.cmRosterDesigOpen;
  cmRosterDesigRemove: typeof import('../../teacher/cm-students.ts').CmStudents.cmRosterDesigRemove;
  cmRosterEll: typeof import('../../teacher/cm-students.ts').CmStudents.cmRosterEll;
  cmRosterField: typeof import('../../teacher/cm-students.ts').CmStudents.cmRosterField;
  cmRosterSearch: typeof import('../../teacher/cm-students.ts').CmStudents.cmRosterSearch;
  cmRosterSort: typeof import('../../teacher/cm-students.ts').CmStudents.cmRosterSort;
  cmRoundPercentSelect: typeof import('../../teacher/cm-grading.ts').CmGrading.cmRoundPercentSelect;
  cmSaveDecay: typeof import('../../teacher/cm-edit-actions.ts').CmEditActions.cmSaveDecay;
  cmSavePointsScale: typeof import('../../teacher/cm-grading.ts').CmGrading.cmSavePointsScale;
  cmSaveStudent: typeof import('../../teacher/cm-students.ts').CmStudents.cmSaveStudent;
  cmSetCalcMethod: typeof import('../../teacher/cm-edit-actions.ts').CmEditActions.cmSetCalcMethod;
  cmSetCoursesCountEqually: typeof import('../../teacher/cm-edit-actions.ts').CmEditActions.cmSetCoursesCountEqually;
  cmSetFolderCountsAsOne: typeof import('../../teacher/cm-edit-actions.ts').CmEditActions.cmSetFolderCountsAsOne;
  cmSetFoldersCountAsOne: typeof import('../../teacher/cm-edit-actions.ts').CmEditActions.cmSetFoldersCountAsOne;
  cmSetGradingSystem: typeof import('../../teacher/cm-edit-actions.ts').CmEditActions.cmSetGradingSystem;
  cmSetLevelOrder: typeof import('../../teacher/cm-edit-actions.ts').CmEditActions.cmSetLevelOrder;
  cmSetRecentLimit: typeof import('../../teacher/cm-edit-actions.ts').CmEditActions.cmSetRecentLimit;
  cmSetRoundPercent: typeof import('../../teacher/cm-edit-actions.ts').CmEditActions.cmSetRoundPercent;
  cmSetTab: typeof import('../../teacher/cm-other-classes.ts').CmOtherClasses.cmSetTab;
  cmShowAddStudent: typeof import('../../teacher/cm-students.ts').CmStudents.cmShowAddStudent;
  cmToggleArchive: typeof import('../../teacher/cm-class-actions.ts').CmClassActions.cmToggleArchive;
  cmToggleColorPalette: typeof import('../../teacher/cm-curriculum.ts').CmCurriculum.cmToggleColorPalette;
  cmUndoImport: typeof import('../../teacher/cm-roster-import.ts').CmRosterImport.cmUndoImport;
  cmUpdateCompGroupName: typeof import('../../teacher/cm-curriculum.ts').CmCurriculum.cmUpdateCompGroupName;
  cmUpdateDecay: typeof import('../../teacher/cm-edit-actions.ts').CmEditActions.cmUpdateDecay;
  /** cm-edit-actions.js says `value: string`, but its own comment says a cleared optional field arrives as null (the late work policy); a method, so the narrower function still fits. */
  cmUpdateField(field: string, value: string | null, inputEl?: HTMLInputElement | null): void;
  cmUpdateStdColor: typeof import('../../teacher/cm-curriculum.ts').CmCurriculum.cmUpdateStdColor;
  cmUpdateStdGroup: typeof import('../../teacher/cm-curriculum.ts').CmCurriculum.cmUpdateStdGroup;
  cmUpdateStdName: typeof import('../../teacher/cm-curriculum.ts').CmCurriculum.cmUpdateStdName;
  cmUpdateStdSubject: typeof import('../../teacher/cm-curriculum.ts').CmCurriculum.cmUpdateStdSubject;
  cmUpdateSubjectColor: typeof import('../../teacher/cm-curriculum.ts').CmCurriculum.cmUpdateSubjectColor;
  cmUpdateSubjectName: typeof import('../../teacher/cm-curriculum.ts').CmCurriculum.cmUpdateSubjectName;
  cwCompToggle: typeof import('../../teacher/cm-wizard.ts').CmWizard.cwCompToggle;
  cwFindInput: typeof import('../../teacher/cm-wizard.ts').CmWizard.cwFindInput;
  cwFinishCreate: typeof import('../../teacher/cm-wizard.ts').CmWizard.cwFinishCreate;
  cwFolderSet: typeof import('../../teacher/cm-wizard.ts').CmWizard.cwFolderSet;
  cwGoBack: typeof import('../../teacher/cm-wizard.ts').CmWizard.cwGoBack;
  cwGoToStep2: typeof import('../../teacher/cm-wizard.ts').CmWizard.cwGoToStep2;
  cwNameInput: typeof import('../../teacher/cm-wizard.ts').CmWizard.cwNameInput;
  cwOpenRow: typeof import('../../teacher/cm-wizard.ts').CmWizard.cwOpenRow;
  cwSelectGrade: typeof import('../../teacher/cm-wizard.ts').CmWizard.cwSelectGrade;
  cwSkipToCustom: typeof import('../../teacher/cm-wizard.ts').CmWizard.cwSkipToCustom;
  cwToggleCourse: typeof import('../../teacher/cm-wizard.ts').CmWizard.cwToggleCourse;
  cwTogglePreset: typeof import('../../teacher/cm-wizard.ts').CmWizard.cwTogglePreset;
  openClassManager: typeof import('../../teacher/cm-other-classes.ts').CmOtherClasses.openClassManager;
  readBlockPicker: typeof import('../../teacher/cm-other-classes.ts').CmOtherClasses.readBlockPicker;
  renderClassManager: typeof import('../../teacher/cm-other-classes.ts').CmOtherClasses.renderClassManager;
  state: CmState;
  _cmCloseStdMenus: typeof import('../../teacher/cm-competency-edit.ts').CmCompetencyEdit._cmCloseStdMenus;
  cmAddTag: typeof import('../../teacher/cm-competency-edit.ts').CmCompetencyEdit.cmAddTag;
  cmCancelCreate: () => void;
  cmCompReviewApply: typeof import('../../teacher/cm-competency-import.ts').CmCompetencyImport.cmCompReviewApply;
  cmCompReviewCancel: typeof import('../../teacher/cm-competency-import.ts').CmCompetencyImport.cmCompReviewCancel;
  cmCompReviewPick: typeof import('../../teacher/cm-competency-import.ts').CmCompetencyImport.cmCompReviewPick;
  cmCompReviewShowSame: typeof import('../../teacher/cm-competency-import.ts').CmCompetencyImport.cmCompReviewShowSame;
  cmCompReviewToggle: typeof import('../../teacher/cm-competency-import.ts').CmCompetencyImport.cmCompReviewToggle;
  cmCreateToggle: (btn: HTMLElement, containerId: string) => void;
  cmDeleteStd: typeof import('../../teacher/cm-competency-edit.ts').CmCompetencyEdit.cmDeleteStd;
  cmDeleteTag: typeof import('../../teacher/cm-competency-edit.ts').CmCompetencyEdit.cmDeleteTag;
  cmDeleteWithdrawn: typeof import('../../teacher/cm-withdrawn.ts').CmWithdrawn.cmDeleteWithdrawn;
  cmIcanAdd: typeof import('../../teacher/cm-competency-edit.ts').CmCompetencyEdit.cmIcanAdd;
  cmIcanDelete: typeof import('../../teacher/cm-competency-edit.ts').CmCompetencyEdit.cmIcanDelete;
  cmIcanEdit: typeof import('../../teacher/cm-competency-edit.ts').CmCompetencyEdit.cmIcanEdit;
  cmLevelsCancel: typeof import('../../teacher/cm-competency-edit.ts').CmCompetencyEdit.cmLevelsCancel;
  cmLevelsDraft: typeof import('../../teacher/cm-competency-edit.ts').CmCompetencyEdit.cmLevelsDraft;
  cmLevelsEdit: typeof import('../../teacher/cm-competency-edit.ts').CmCompetencyEdit.cmLevelsEdit;
  cmLevelsSave: typeof import('../../teacher/cm-competency-edit.ts').CmCompetencyEdit.cmLevelsSave;
  cmReenrolStudent: typeof import('../../teacher/cm-withdrawn.ts').CmWithdrawn.cmReenrolStudent;
  cmRelinkCancel: typeof import('../../teacher/cm-relink.ts').CmRelink.cmRelinkCancel;
  cmRelinkNext: typeof import('../../teacher/cm-relink.ts').CmRelink.cmRelinkNext;
  cmSelectClass: (cid: string) => void;
  cmStartCreate: () => void;
  cmStartRelink: typeof import('../../teacher/cm-relink.ts').CmRelink.cmStartRelink;
  cmStdCodeLive: typeof import('../../teacher/cm-competency-edit.ts').CmCompetencyEdit.cmStdCodeLive;
  cmStdEditWording: typeof import('../../teacher/cm-competency-edit.ts').CmCompetencyEdit.cmStdEditWording;
  cmStdFinishWording: typeof import('../../teacher/cm-competency-edit.ts').CmCompetencyEdit.cmStdFinishWording;
  cmStdLabelLive: typeof import('../../teacher/cm-competency-edit.ts').CmCompetencyEdit.cmStdLabelLive;
  cmStdRestoreWording: typeof import('../../teacher/cm-competency-edit.ts').CmCompetencyEdit.cmStdRestoreWording;
  cmStdToggleMenu: typeof import('../../teacher/cm-competency-edit.ts').CmCompetencyEdit.cmStdToggleMenu;
  cmToggleStdCard: typeof import('../../teacher/cm-competency-cards.ts').CmCompetencyCards.cmToggleStdCard;
  cmToggleStdFolder: typeof import('../../teacher/cm-competency-cards.ts').CmCompetencyCards.cmToggleStdFolder;
  cmUpdateStdCode: typeof import('../../teacher/cm-competency-edit.ts').CmCompetencyEdit.cmUpdateStdCode;
  cmUpdateStdLabel: typeof import('../../teacher/cm-competency-edit.ts').CmCompetencyEdit.cmUpdateStdLabel;
  cmUpdateTagLabel: typeof import('../../teacher/cm-competency-edit.ts').CmCompetencyEdit.cmUpdateTagLabel;
  cmUpdateTagText: typeof import('../../teacher/cm-competency-edit.ts').CmCompetencyEdit.cmUpdateTagText;
  cwGradeInput: (value: string) => void;
}

/** The second configure call: the three the terms and help modules supply. */
export interface CmDispatchTermHandover {
  cmShowStdHelp: typeof import('../../teacher/cm-std-help.ts').CmStdHelp.cmShowStdHelp;
  cmTermLive: typeof import('../../teacher/cm-terms.ts').CmTerms.cmTermLive;
  cmTermSchool: typeof import('../../teacher/cm-terms.ts').CmTerms.cmTermSchool;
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
  typeof import('../../teacher/cm-questionnaires.ts').CmQuestionnaires.handleChange
>[0];
/** The kinds of change the roster import lists (cmImportToggle). */
export type ImportKind = Parameters<CmDispatchHost['cmImportToggle']>[0];

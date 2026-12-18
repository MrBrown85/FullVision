type CmState = import('../../teacher/dash-class-manager.ts').CmState;

/** What DashClassManager hands CmOtherClasses.configure in its first call: everything but the two terms functions. */
export interface CmOtherHandoverMain {
  state: CmState;
  _cmCatPrepare: typeof import('../../teacher/cm-edit-actions.ts').CmEditActions._cmCatPrepare;
  _cmCatState: typeof import('../../teacher/cm-edit-actions.ts').CmEditActions._cmCatState;
  _cmRenderCompReview: typeof import('../../teacher/cm-competency-import.ts').CmCompetencyImport._cmRenderCompReview;
  _cmRenderCompToolbar: typeof import('../../teacher/cm-curriculum.ts').CmCurriculum._cmRenderCompToolbar;
  _cmRenderFoldersCountAsOne: typeof import('../../teacher/cm-grading.ts').CmGrading._cmRenderFoldersCountAsOne;
  _cmRenderGradingTab: typeof import('../../teacher/cm-grading.ts').CmGrading._cmRenderGradingTab;
  _cmRenderStdCard: typeof import('../../teacher/cm-competency-cards.ts').CmCompetencyCards._cmRenderStdCard;
  _cmRestoreKeptFocus: typeof import('../../teacher/cm-dispatch.ts').CmDispatch._cmRestoreKeptFocus;
  cmStartCreate: () => void;
  renderCmCreateForm: typeof import('../../teacher/cm-wizard.ts').CmWizard.renderCmCreateForm;
  renderCmRelinkPanel: typeof import('../../teacher/cm-relink.ts').CmRelink.renderCmRelinkPanel;
  renderWithdrawnList: typeof import('../../teacher/cm-withdrawn.ts').CmWithdrawn.renderWithdrawnList;
  _cmFloatOverScroll: typeof import('../../teacher/cm-students.ts').CmStudents._cmFloatOverScroll;
  _cmImportDoneHtml: typeof import('../../teacher/cm-roster-import.ts').CmRosterImport._cmImportDoneHtml;
  _cmImportErrorHtml: typeof import('../../teacher/cm-roster-import.ts').CmRosterImport._cmImportErrorHtml;
  _cmLoadGuardians: typeof import('../../teacher/cm-students.ts').CmStudents._cmLoadGuardians;
  _cmRenderImportReview: typeof import('../../teacher/cm-guardians.ts').CmGuardians._cmRenderImportReview;
  _cmRosterHtml: typeof import('../../teacher/cm-students.ts').CmStudents._cmRosterHtml;
  _cmRosterSummary: typeof import('../../teacher/cm-students.ts').CmStudents._cmRosterSummary;
  cmImportEmptyHtml: typeof import('../../teacher/cm-roster-import.ts').CmRosterImport.cmImportEmptyHtml;
  cmImportFormatHtml: typeof import('../../teacher/cm-roster-import.ts').CmRosterImport.cmImportFormatHtml;
}

/** What DashClassManager hands it in its second call, once Reporting Terms is loaded. */
export interface CmOtherHandoverTerms {
  _cmRenderReportingTermsField: typeof import('../../teacher/cm-terms.ts').CmTerms._cmRenderReportingTermsField;
  _cmTermSchool: typeof import('../../teacher/cm-terms.ts').CmTerms._cmTermSchool;
}

export type CmOtherHandover = CmOtherHandoverMain | CmOtherHandoverTerms;

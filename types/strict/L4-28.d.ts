type CmState = import('../../teacher/dash-class-manager.js').CmState;

/** What DashClassManager hands CmOtherClasses.configure in its first call: everything but the two terms functions. */
export interface CmOtherHandoverMain {
  state: CmState;
  _cmCatPrepare: typeof import('../../teacher/cm-edit-actions.js').CmEditActions._cmCatPrepare;
  _cmCatState: typeof import('../../teacher/cm-edit-actions.js').CmEditActions._cmCatState;
  _cmRenderCompReview: typeof import('../../teacher/cm-competency-import.js').CmCompetencyImport._cmRenderCompReview;
  _cmRenderCompToolbar: typeof import('../../teacher/cm-curriculum.js').CmCurriculum._cmRenderCompToolbar;
  _cmRenderFoldersCountAsOne: typeof import('../../teacher/cm-grading.js').CmGrading._cmRenderFoldersCountAsOne;
  _cmRenderGradingTab: typeof import('../../teacher/cm-grading.js').CmGrading._cmRenderGradingTab;
  _cmRenderStdCard: typeof import('../../teacher/cm-competency-cards.js').CmCompetencyCards._cmRenderStdCard;
  _cmRestoreKeptFocus: typeof import('../../teacher/cm-dispatch.js').CmDispatch._cmRestoreKeptFocus;
  cmStartCreate: () => void;
  renderCmCreateForm: typeof import('../../teacher/cm-wizard.js').CmWizard.renderCmCreateForm;
  renderCmRelinkPanel: typeof import('../../teacher/cm-relink.js').CmRelink.renderCmRelinkPanel;
  renderWithdrawnList: typeof import('../../teacher/cm-withdrawn.js').CmWithdrawn.renderWithdrawnList;
  _cmFloatOverScroll: typeof import('../../teacher/cm-students.js').CmStudents._cmFloatOverScroll;
  _cmImportDoneHtml: typeof import('../../teacher/cm-roster-import.js').CmRosterImport._cmImportDoneHtml;
  _cmImportErrorHtml: typeof import('../../teacher/cm-roster-import.js').CmRosterImport._cmImportErrorHtml;
  _cmLoadGuardians: typeof import('../../teacher/cm-students.js').CmStudents._cmLoadGuardians;
  _cmRenderImportReview: typeof import('../../teacher/cm-guardians.js').CmGuardians._cmRenderImportReview;
  _cmRosterHtml: typeof import('../../teacher/cm-students.js').CmStudents._cmRosterHtml;
  _cmRosterSummary: typeof import('../../teacher/cm-students.js').CmStudents._cmRosterSummary;
  cmImportEmptyHtml: typeof import('../../teacher/cm-roster-import.js').CmRosterImport.cmImportEmptyHtml;
  cmImportFormatHtml: typeof import('../../teacher/cm-roster-import.js').CmRosterImport.cmImportFormatHtml;
}

/** What DashClassManager hands it in its second call, once Reporting Terms is loaded. */
export interface CmOtherHandoverTerms {
  _cmRenderReportingTermsField: typeof import('../../teacher/cm-terms.js').CmTerms._cmRenderReportingTermsField;
  _cmTermSchool: typeof import('../../teacher/cm-terms.js').CmTerms._cmTermSchool;
}

export type CmOtherHandover = CmOtherHandoverMain | CmOtherHandoverTerms;

// @ts-check
/* cm-dispatch.js — Class Settings: the click, input, change, key and blur handlers. Moved from teacher/dash-class-manager.js
   on 2026-11-26 with scripts/split/cut.mjs, as text, unchanged. DashClassManager hands
   over what this file uses through configure(). It loads before dash-class-manager.js. */
import { CmGradingBars } from './cm-grading-bars.ts';
import { CmPctEdit } from './cm-pct-edit.ts';
import { CmPtsEdit } from './cm-pts-edit.ts';
import { CmQuestionnaires } from './cm-questionnaires.ts';

export const CmDispatch = (function () {
  'use strict';

  /* Handed over by DashClassManager (configure). */
  var _cmCloseRosterPicker: import('../types/strict/L4-27').CmDispatchHost['_cmCloseRosterPicker'],
    _cmRosterKeydown: import('../types/strict/L4-27').CmDispatchHost['_cmRosterKeydown'],
    _cmShownTabs: import('../types/strict/L4-27').CmDispatchHost['_cmShownTabs'],
    _cmTabShown: import('../types/strict/L4-27').CmDispatchHost['_cmTabShown'],
    _cwRailSync: import('../types/strict/L4-27').CmDispatchHost['_cwRailSync'],
    blockChipSelect: import('../types/strict/L4-27').CmDispatchHost['blockChipSelect'],
    blockOtherInput: import('../types/strict/L4-27').CmDispatchHost['blockOtherInput'],
    closeClassManager: import('../types/strict/L4-27').CmDispatchHost['closeClassManager'],
    cmAddCompGroup: import('../types/strict/L4-27').CmDispatchHost['cmAddCompGroup'],
    cmAddStd: import('../types/strict/L4-27').CmDispatchHost['cmAddStd'],
    cmAddSubject: import('../types/strict/L4-27').CmDispatchHost['cmAddSubject'],
    cmBcPointsScale: import('../types/strict/L4-27').CmDispatchHost['cmBcPointsScale'],
    cmCancelImport: import('../types/strict/L4-27').CmDispatchHost['cmCancelImport'],
    cmCatAdd: import('../types/strict/L4-27').CmDispatchHost['cmCatAdd'],
    cmCatAssignUncategorized: import('../types/strict/L4-27').CmDispatchHost['cmCatAssignUncategorized'],
    cmCatDelete: import('../types/strict/L4-27').CmDispatchHost['cmCatDelete'],
    cmCatMode: import('../types/strict/L4-27').CmDispatchHost['cmCatMode'],
    cmCatMoveCancel: import('../types/strict/L4-27').CmDispatchHost['cmCatMoveCancel'],
    cmCatMoveDelete: import('../types/strict/L4-27').CmDispatchHost['cmCatMoveDelete'],
    cmCatNameLive: import('../types/strict/L4-27').CmDispatchHost['cmCatNameLive'],
    cmCatNoticeDone: import('../types/strict/L4-27').CmDispatchHost['cmCatNoticeDone'],
    cmCatSave: import('../types/strict/L4-27').CmDispatchHost['cmCatSave'],
    cmCatWeightLive: import('../types/strict/L4-27').CmDispatchHost['cmCatWeightLive'],
    cmCheckStudent: import('../types/strict/L4-27').CmDispatchHost['cmCheckStudent'],
    cmChooseRosterFile: import('../types/strict/L4-27').CmDispatchHost['cmChooseRosterFile'],
    cmCloseAddStudent: import('../types/strict/L4-27').CmDispatchHost['cmCloseAddStudent'],
    cmCloseImportDone: import('../types/strict/L4-27').CmDispatchHost['cmCloseImportDone'],
    cmCloseImportFormat: import('../types/strict/L4-27').CmDispatchHost['cmCloseImportFormat'],
    cmCompCSV: import('../types/strict/L4-27').CmDispatchHost['cmCompCSV'],
    cmCompExport: import('../types/strict/L4-27').CmDispatchHost['cmCompExport'],
    cmCompImport: import('../types/strict/L4-27').CmDispatchHost['cmCompImport'],
    cmCompMove: import('../types/strict/L4-27').CmDispatchHost['cmCompMove'],
    cmCompRemoveSelected: import('../types/strict/L4-27').CmDispatchHost['cmCompRemoveSelected'],
    cmCompSelectAll: import('../types/strict/L4-27').CmDispatchHost['cmCompSelectAll'],
    cmCompSelectDone: import('../types/strict/L4-27').CmDispatchHost['cmCompSelectDone'],
    cmCompSelectStart: import('../types/strict/L4-27').CmDispatchHost['cmCompSelectStart'],
    cmCompToggle: import('../types/strict/L4-27').CmDispatchHost['cmCompToggle'],
    cmConfirmImport: import('../types/strict/L4-27').CmDispatchHost['cmConfirmImport'],
    cmDeleteCompGroup: import('../types/strict/L4-27').CmDispatchHost['cmDeleteCompGroup'],
    cmDeleteCourse: import('../types/strict/L4-27').CmDispatchHost['cmDeleteCourse'],
    cmDeleteSubject: import('../types/strict/L4-27').CmDispatchHost['cmDeleteSubject'],
    cmDownloadBackup: import('../types/strict/L4-27').CmDispatchHost['cmDownloadBackup'],
    cmDuplicateCourse: import('../types/strict/L4-27').CmDispatchHost['cmDuplicateCourse'],
    cmFolderCountChoice: import('../types/strict/L4-27').CmDispatchHost['cmFolderCountChoice'],
    cmHandleCSV: import('../types/strict/L4-27').CmDispatchHost['cmHandleCSV'],
    cmImportChooseNames: import('../types/strict/L4-27').CmDispatchHost['cmImportChooseNames'],
    cmImportDateOrder: import('../types/strict/L4-27').CmDispatchHost['cmImportDateOrder'],
    cmImportFix: import('../types/strict/L4-27').CmDispatchHost['cmImportFix'],
    cmImportMap: import('../types/strict/L4-27').CmDispatchHost['cmImportMap'],
    cmImportPick: import('../types/strict/L4-27').CmDispatchHost['cmImportPick'],
    cmImportRoster: import('../types/strict/L4-27').CmDispatchHost['cmImportRoster'],
    cmImportShowAll: import('../types/strict/L4-27').CmDispatchHost['cmImportShowAll'],
    cmImportShowBlanks: import('../types/strict/L4-27').CmDispatchHost['cmImportShowBlanks'],
    cmImportShowColumns: import('../types/strict/L4-27').CmDispatchHost['cmImportShowColumns'],
    cmImportToggle: import('../types/strict/L4-27').CmDispatchHost['cmImportToggle'],
    cmImportToggleAll: import('../types/strict/L4-27').CmDispatchHost['cmImportToggleAll'],
    cmMatchPointsScale: import('../types/strict/L4-27').CmDispatchHost['cmMatchPointsScale'],
    cmOpenDemoMode: import('../types/strict/L4-27').CmDispatchHost['cmOpenDemoMode'],
    cmOpenGradebook: import('../types/strict/L4-27').CmDispatchHost['cmOpenGradebook'],
    cmOpenGroupColorPop: import('../types/strict/L4-27').CmDispatchHost['cmOpenGroupColorPop'],
    cmOpenSetupCopy: import('../types/strict/L4-27').CmDispatchHost['cmOpenSetupCopy'],
    cmOpenStudentPage: import('../types/strict/L4-27').CmDispatchHost['cmOpenStudentPage'],
    cmPickColor: import('../types/strict/L4-27').CmDispatchHost['cmPickColor'],
    cmPtsLive: import('../types/strict/L4-27').CmDispatchHost['cmPtsLive'],
    cmRemoveStudent: import('../types/strict/L4-27').CmDispatchHost['cmRemoveStudent'],
    cmResetPointsScale: import('../types/strict/L4-27').CmDispatchHost['cmResetPointsScale'],
    cmRestoreBackup: import('../types/strict/L4-27').CmDispatchHost['cmRestoreBackup'],
    cmRosterDesigAdd: import('../types/strict/L4-27').CmDispatchHost['cmRosterDesigAdd'],
    cmRosterDesigOpen: import('../types/strict/L4-27').CmDispatchHost['cmRosterDesigOpen'],
    cmRosterDesigRemove: import('../types/strict/L4-27').CmDispatchHost['cmRosterDesigRemove'],
    cmRosterEll: import('../types/strict/L4-27').CmDispatchHost['cmRosterEll'],
    cmRosterField: import('../types/strict/L4-27').CmDispatchHost['cmRosterField'],
    cmRosterSearch: import('../types/strict/L4-27').CmDispatchHost['cmRosterSearch'],
    cmRosterSort: import('../types/strict/L4-27').CmDispatchHost['cmRosterSort'],
    cmRoundPercentSelect: import('../types/strict/L4-27').CmDispatchHost['cmRoundPercentSelect'],
    cmSaveDecay: import('../types/strict/L4-27').CmDispatchHost['cmSaveDecay'],
    cmSavePointsScale: import('../types/strict/L4-27').CmDispatchHost['cmSavePointsScale'],
    cmSaveStudent: import('../types/strict/L4-27').CmDispatchHost['cmSaveStudent'],
    cmSetCalcMethod: import('../types/strict/L4-27').CmDispatchHost['cmSetCalcMethod'],
    cmSetCoursesCountEqually: import('../types/strict/L4-27').CmDispatchHost['cmSetCoursesCountEqually'],
    cmSetFolderCountsAsOne: import('../types/strict/L4-27').CmDispatchHost['cmSetFolderCountsAsOne'],
    cmSetFoldersCountAsOne: import('../types/strict/L4-27').CmDispatchHost['cmSetFoldersCountAsOne'],
    cmSetGradingSystem: import('../types/strict/L4-27').CmDispatchHost['cmSetGradingSystem'],
    cmSetLevelOrder: import('../types/strict/L4-27').CmDispatchHost['cmSetLevelOrder'],
    cmSetRecentLimit: import('../types/strict/L4-27').CmDispatchHost['cmSetRecentLimit'],
    cmSetRoundPercent: import('../types/strict/L4-27').CmDispatchHost['cmSetRoundPercent'],
    cmSetTab: import('../types/strict/L4-27').CmDispatchHost['cmSetTab'],
    cmShowAddStudent: import('../types/strict/L4-27').CmDispatchHost['cmShowAddStudent'],
    cmShowStdHelp: import('../types/strict/L4-27').CmDispatchHost['cmShowStdHelp'],
    cmTermLive: import('../types/strict/L4-27').CmDispatchHost['cmTermLive'],
    cmTermSchool: import('../types/strict/L4-27').CmDispatchHost['cmTermSchool'],
    cmToggleArchive: import('../types/strict/L4-27').CmDispatchHost['cmToggleArchive'],
    cmToggleColorPalette: import('../types/strict/L4-27').CmDispatchHost['cmToggleColorPalette'],
    cmUndoImport: import('../types/strict/L4-27').CmDispatchHost['cmUndoImport'],
    cmUpdateCompGroupName: import('../types/strict/L4-27').CmDispatchHost['cmUpdateCompGroupName'],
    cmUpdateDecay: import('../types/strict/L4-27').CmDispatchHost['cmUpdateDecay'],
    cmUpdateField: import('../types/strict/L4-27').CmDispatchHost['cmUpdateField'],
    cmUpdateStdColor: import('../types/strict/L4-27').CmDispatchHost['cmUpdateStdColor'],
    cmUpdateStdGroup: import('../types/strict/L4-27').CmDispatchHost['cmUpdateStdGroup'],
    cmUpdateStdName: import('../types/strict/L4-27').CmDispatchHost['cmUpdateStdName'],
    cmUpdateStdSubject: import('../types/strict/L4-27').CmDispatchHost['cmUpdateStdSubject'],
    cmUpdateSubjectColor: import('../types/strict/L4-27').CmDispatchHost['cmUpdateSubjectColor'],
    cmUpdateSubjectName: import('../types/strict/L4-27').CmDispatchHost['cmUpdateSubjectName'],
    cwCompToggle: import('../types/strict/L4-27').CmDispatchHost['cwCompToggle'],
    cwFindInput: import('../types/strict/L4-27').CmDispatchHost['cwFindInput'],
    cwFinishCreate: import('../types/strict/L4-27').CmDispatchHost['cwFinishCreate'],
    cwFolderSet: import('../types/strict/L4-27').CmDispatchHost['cwFolderSet'],
    cwGoBack: import('../types/strict/L4-27').CmDispatchHost['cwGoBack'],
    cwGoToStep2: import('../types/strict/L4-27').CmDispatchHost['cwGoToStep2'],
    cwNameInput: import('../types/strict/L4-27').CmDispatchHost['cwNameInput'],
    cwOpenRow: import('../types/strict/L4-27').CmDispatchHost['cwOpenRow'],
    cwSelectGrade: import('../types/strict/L4-27').CmDispatchHost['cwSelectGrade'],
    cwSkipToCustom: import('../types/strict/L4-27').CmDispatchHost['cwSkipToCustom'],
    cwToggleCourse: import('../types/strict/L4-27').CmDispatchHost['cwToggleCourse'],
    cwTogglePreset: import('../types/strict/L4-27').CmDispatchHost['cwTogglePreset'],
    openClassManager: import('../types/strict/L4-27').CmDispatchHost['openClassManager'],
    readBlockPicker: import('../types/strict/L4-27').CmDispatchHost['readBlockPicker'],
    renderClassManager: import('../types/strict/L4-27').CmDispatchHost['renderClassManager'],
    state: import('../types/strict/L4-27').CmDispatchHost['state'],
    _cmCloseStdMenus: import('../types/strict/L4-27').CmDispatchHost['_cmCloseStdMenus'],
    cmAddTag: import('../types/strict/L4-27').CmDispatchHost['cmAddTag'],
    cmCancelCreate: import('../types/strict/L4-27').CmDispatchHost['cmCancelCreate'],
    cmCompReviewApply: import('../types/strict/L4-27').CmDispatchHost['cmCompReviewApply'],
    cmCompReviewCancel: import('../types/strict/L4-27').CmDispatchHost['cmCompReviewCancel'],
    cmCompReviewPick: import('../types/strict/L4-27').CmDispatchHost['cmCompReviewPick'],
    cmCompReviewShowSame: import('../types/strict/L4-27').CmDispatchHost['cmCompReviewShowSame'],
    cmCompReviewToggle: import('../types/strict/L4-27').CmDispatchHost['cmCompReviewToggle'],
    cmCreateToggle: import('../types/strict/L4-27').CmDispatchHost['cmCreateToggle'],
    cmDeleteStd: import('../types/strict/L4-27').CmDispatchHost['cmDeleteStd'],
    cmDeleteTag: import('../types/strict/L4-27').CmDispatchHost['cmDeleteTag'],
    cmDeleteWithdrawn: import('../types/strict/L4-27').CmDispatchHost['cmDeleteWithdrawn'],
    cmIcanAdd: import('../types/strict/L4-27').CmDispatchHost['cmIcanAdd'],
    cmIcanDelete: import('../types/strict/L4-27').CmDispatchHost['cmIcanDelete'],
    cmIcanEdit: import('../types/strict/L4-27').CmDispatchHost['cmIcanEdit'],
    cmLevelsCancel: import('../types/strict/L4-27').CmDispatchHost['cmLevelsCancel'],
    cmLevelsDraft: import('../types/strict/L4-27').CmDispatchHost['cmLevelsDraft'],
    cmLevelsEdit: import('../types/strict/L4-27').CmDispatchHost['cmLevelsEdit'],
    cmLevelsSave: import('../types/strict/L4-27').CmDispatchHost['cmLevelsSave'],
    cmReenrolStudent: import('../types/strict/L4-27').CmDispatchHost['cmReenrolStudent'],
    cmRelinkCancel: import('../types/strict/L4-27').CmDispatchHost['cmRelinkCancel'],
    cmRelinkNext: import('../types/strict/L4-27').CmDispatchHost['cmRelinkNext'],
    cmSelectClass: import('../types/strict/L4-27').CmDispatchHost['cmSelectClass'],
    cmStartCreate: import('../types/strict/L4-27').CmDispatchHost['cmStartCreate'],
    cmStartRelink: import('../types/strict/L4-27').CmDispatchHost['cmStartRelink'],
    cmStdCodeLive: import('../types/strict/L4-27').CmDispatchHost['cmStdCodeLive'],
    cmStdEditWording: import('../types/strict/L4-27').CmDispatchHost['cmStdEditWording'],
    cmStdFinishWording: import('../types/strict/L4-27').CmDispatchHost['cmStdFinishWording'],
    cmStdLabelLive: import('../types/strict/L4-27').CmDispatchHost['cmStdLabelLive'],
    cmStdRestoreWording: import('../types/strict/L4-27').CmDispatchHost['cmStdRestoreWording'],
    cmStdToggleMenu: import('../types/strict/L4-27').CmDispatchHost['cmStdToggleMenu'],
    cmToggleStdCard: import('../types/strict/L4-27').CmDispatchHost['cmToggleStdCard'],
    cmToggleStdFolder: import('../types/strict/L4-27').CmDispatchHost['cmToggleStdFolder'],
    cmUpdateStdCode: import('../types/strict/L4-27').CmDispatchHost['cmUpdateStdCode'],
    cmUpdateStdLabel: import('../types/strict/L4-27').CmDispatchHost['cmUpdateStdLabel'],
    cmUpdateTagLabel: import('../types/strict/L4-27').CmDispatchHost['cmUpdateTagLabel'],
    cmUpdateTagText: import('../types/strict/L4-27').CmDispatchHost['cmUpdateTagText'],
    cwGradeInput: import('../types/strict/L4-27').CmDispatchHost['cwGradeInput'];
  function configure(
    h: import('../types/strict/L4-27').CmDispatchHandover | import('../types/strict/L4-27').CmDispatchTermHandover,
  ) {
    if ('_cmCloseRosterPicker' in h) _cmCloseRosterPicker = h._cmCloseRosterPicker;
    if ('_cmRosterKeydown' in h) _cmRosterKeydown = h._cmRosterKeydown;
    if ('_cmShownTabs' in h) _cmShownTabs = h._cmShownTabs;
    if ('_cmTabShown' in h) _cmTabShown = h._cmTabShown;
    if ('_cwRailSync' in h) _cwRailSync = h._cwRailSync;
    if ('blockChipSelect' in h) blockChipSelect = h.blockChipSelect;
    if ('blockOtherInput' in h) blockOtherInput = h.blockOtherInput;
    if ('closeClassManager' in h) closeClassManager = h.closeClassManager;
    if ('cmAddCompGroup' in h) cmAddCompGroup = h.cmAddCompGroup;
    if ('cmAddStd' in h) cmAddStd = h.cmAddStd;
    if ('cmAddSubject' in h) cmAddSubject = h.cmAddSubject;
    if ('cmBcPointsScale' in h) cmBcPointsScale = h.cmBcPointsScale;
    if ('cmCancelImport' in h) cmCancelImport = h.cmCancelImport;
    if ('cmCatAdd' in h) cmCatAdd = h.cmCatAdd;
    if ('cmCatAssignUncategorized' in h) cmCatAssignUncategorized = h.cmCatAssignUncategorized;
    if ('cmCatDelete' in h) cmCatDelete = h.cmCatDelete;
    if ('cmCatMode' in h) cmCatMode = h.cmCatMode;
    if ('cmCatMoveCancel' in h) cmCatMoveCancel = h.cmCatMoveCancel;
    if ('cmCatMoveDelete' in h) cmCatMoveDelete = h.cmCatMoveDelete;
    if ('cmCatNameLive' in h) cmCatNameLive = h.cmCatNameLive;
    if ('cmCatNoticeDone' in h) cmCatNoticeDone = h.cmCatNoticeDone;
    if ('cmCatSave' in h) cmCatSave = h.cmCatSave;
    if ('cmCatWeightLive' in h) cmCatWeightLive = h.cmCatWeightLive;
    if ('cmCheckStudent' in h) cmCheckStudent = h.cmCheckStudent;
    if ('cmChooseRosterFile' in h) cmChooseRosterFile = h.cmChooseRosterFile;
    if ('cmCloseAddStudent' in h) cmCloseAddStudent = h.cmCloseAddStudent;
    if ('cmCloseImportDone' in h) cmCloseImportDone = h.cmCloseImportDone;
    if ('cmCloseImportFormat' in h) cmCloseImportFormat = h.cmCloseImportFormat;
    if ('cmCompCSV' in h) cmCompCSV = h.cmCompCSV;
    if ('cmCompExport' in h) cmCompExport = h.cmCompExport;
    if ('cmCompImport' in h) cmCompImport = h.cmCompImport;
    if ('cmCompMove' in h) cmCompMove = h.cmCompMove;
    if ('cmCompRemoveSelected' in h) cmCompRemoveSelected = h.cmCompRemoveSelected;
    if ('cmCompSelectAll' in h) cmCompSelectAll = h.cmCompSelectAll;
    if ('cmCompSelectDone' in h) cmCompSelectDone = h.cmCompSelectDone;
    if ('cmCompSelectStart' in h) cmCompSelectStart = h.cmCompSelectStart;
    if ('cmCompToggle' in h) cmCompToggle = h.cmCompToggle;
    if ('cmConfirmImport' in h) cmConfirmImport = h.cmConfirmImport;
    if ('cmDeleteCompGroup' in h) cmDeleteCompGroup = h.cmDeleteCompGroup;
    if ('cmDeleteCourse' in h) cmDeleteCourse = h.cmDeleteCourse;
    if ('cmDeleteSubject' in h) cmDeleteSubject = h.cmDeleteSubject;
    if ('cmDownloadBackup' in h) cmDownloadBackup = h.cmDownloadBackup;
    if ('cmDuplicateCourse' in h) cmDuplicateCourse = h.cmDuplicateCourse;
    if ('cmFolderCountChoice' in h) cmFolderCountChoice = h.cmFolderCountChoice;
    if ('cmHandleCSV' in h) cmHandleCSV = h.cmHandleCSV;
    if ('cmImportChooseNames' in h) cmImportChooseNames = h.cmImportChooseNames;
    if ('cmImportDateOrder' in h) cmImportDateOrder = h.cmImportDateOrder;
    if ('cmImportFix' in h) cmImportFix = h.cmImportFix;
    if ('cmImportMap' in h) cmImportMap = h.cmImportMap;
    if ('cmImportPick' in h) cmImportPick = h.cmImportPick;
    if ('cmImportRoster' in h) cmImportRoster = h.cmImportRoster;
    if ('cmImportShowAll' in h) cmImportShowAll = h.cmImportShowAll;
    if ('cmImportShowBlanks' in h) cmImportShowBlanks = h.cmImportShowBlanks;
    if ('cmImportShowColumns' in h) cmImportShowColumns = h.cmImportShowColumns;
    if ('cmImportToggle' in h) cmImportToggle = h.cmImportToggle;
    if ('cmImportToggleAll' in h) cmImportToggleAll = h.cmImportToggleAll;
    if ('cmMatchPointsScale' in h) cmMatchPointsScale = h.cmMatchPointsScale;
    if ('cmOpenDemoMode' in h) cmOpenDemoMode = h.cmOpenDemoMode;
    if ('cmOpenGradebook' in h) cmOpenGradebook = h.cmOpenGradebook;
    if ('cmOpenGroupColorPop' in h) cmOpenGroupColorPop = h.cmOpenGroupColorPop;
    if ('cmOpenSetupCopy' in h) cmOpenSetupCopy = h.cmOpenSetupCopy;
    if ('cmOpenStudentPage' in h) cmOpenStudentPage = h.cmOpenStudentPage;
    if ('cmPickColor' in h) cmPickColor = h.cmPickColor;
    if ('cmPtsLive' in h) cmPtsLive = h.cmPtsLive;
    if ('cmRemoveStudent' in h) cmRemoveStudent = h.cmRemoveStudent;
    if ('cmResetPointsScale' in h) cmResetPointsScale = h.cmResetPointsScale;
    if ('cmRestoreBackup' in h) cmRestoreBackup = h.cmRestoreBackup;
    if ('cmRosterDesigAdd' in h) cmRosterDesigAdd = h.cmRosterDesigAdd;
    if ('cmRosterDesigOpen' in h) cmRosterDesigOpen = h.cmRosterDesigOpen;
    if ('cmRosterDesigRemove' in h) cmRosterDesigRemove = h.cmRosterDesigRemove;
    if ('cmRosterEll' in h) cmRosterEll = h.cmRosterEll;
    if ('cmRosterField' in h) cmRosterField = h.cmRosterField;
    if ('cmRosterSearch' in h) cmRosterSearch = h.cmRosterSearch;
    if ('cmRosterSort' in h) cmRosterSort = h.cmRosterSort;
    if ('cmRoundPercentSelect' in h) cmRoundPercentSelect = h.cmRoundPercentSelect;
    if ('cmSaveDecay' in h) cmSaveDecay = h.cmSaveDecay;
    if ('cmSavePointsScale' in h) cmSavePointsScale = h.cmSavePointsScale;
    if ('cmSaveStudent' in h) cmSaveStudent = h.cmSaveStudent;
    if ('cmSetCalcMethod' in h) cmSetCalcMethod = h.cmSetCalcMethod;
    if ('cmSetCoursesCountEqually' in h) cmSetCoursesCountEqually = h.cmSetCoursesCountEqually;
    if ('cmSetFolderCountsAsOne' in h) cmSetFolderCountsAsOne = h.cmSetFolderCountsAsOne;
    if ('cmSetFoldersCountAsOne' in h) cmSetFoldersCountAsOne = h.cmSetFoldersCountAsOne;
    if ('cmSetGradingSystem' in h) cmSetGradingSystem = h.cmSetGradingSystem;
    if ('cmSetLevelOrder' in h) cmSetLevelOrder = h.cmSetLevelOrder;
    if ('cmSetRecentLimit' in h) cmSetRecentLimit = h.cmSetRecentLimit;
    if ('cmSetRoundPercent' in h) cmSetRoundPercent = h.cmSetRoundPercent;
    if ('cmSetTab' in h) cmSetTab = h.cmSetTab;
    if ('cmShowAddStudent' in h) cmShowAddStudent = h.cmShowAddStudent;
    if ('cmShowStdHelp' in h) cmShowStdHelp = h.cmShowStdHelp;
    if ('cmTermLive' in h) cmTermLive = h.cmTermLive;
    if ('cmTermSchool' in h) cmTermSchool = h.cmTermSchool;
    if ('cmToggleArchive' in h) cmToggleArchive = h.cmToggleArchive;
    if ('cmToggleColorPalette' in h) cmToggleColorPalette = h.cmToggleColorPalette;
    if ('cmUndoImport' in h) cmUndoImport = h.cmUndoImport;
    if ('cmUpdateCompGroupName' in h) cmUpdateCompGroupName = h.cmUpdateCompGroupName;
    if ('cmUpdateDecay' in h) cmUpdateDecay = h.cmUpdateDecay;
    if ('cmUpdateField' in h) cmUpdateField = h.cmUpdateField;
    if ('cmUpdateStdColor' in h) cmUpdateStdColor = h.cmUpdateStdColor;
    if ('cmUpdateStdGroup' in h) cmUpdateStdGroup = h.cmUpdateStdGroup;
    if ('cmUpdateStdName' in h) cmUpdateStdName = h.cmUpdateStdName;
    if ('cmUpdateStdSubject' in h) cmUpdateStdSubject = h.cmUpdateStdSubject;
    if ('cmUpdateSubjectColor' in h) cmUpdateSubjectColor = h.cmUpdateSubjectColor;
    if ('cmUpdateSubjectName' in h) cmUpdateSubjectName = h.cmUpdateSubjectName;
    if ('cwCompToggle' in h) cwCompToggle = h.cwCompToggle;
    if ('cwFindInput' in h) cwFindInput = h.cwFindInput;
    if ('cwFinishCreate' in h) cwFinishCreate = h.cwFinishCreate;
    if ('cwFolderSet' in h) cwFolderSet = h.cwFolderSet;
    if ('cwGoBack' in h) cwGoBack = h.cwGoBack;
    if ('cwGoToStep2' in h) cwGoToStep2 = h.cwGoToStep2;
    if ('cwNameInput' in h) cwNameInput = h.cwNameInput;
    if ('cwOpenRow' in h) cwOpenRow = h.cwOpenRow;
    if ('cwSelectGrade' in h) cwSelectGrade = h.cwSelectGrade;
    if ('cwSkipToCustom' in h) cwSkipToCustom = h.cwSkipToCustom;
    if ('cwToggleCourse' in h) cwToggleCourse = h.cwToggleCourse;
    if ('cwTogglePreset' in h) cwTogglePreset = h.cwTogglePreset;
    if ('openClassManager' in h) openClassManager = h.openClassManager;
    if ('readBlockPicker' in h) readBlockPicker = h.readBlockPicker;
    if ('renderClassManager' in h) renderClassManager = h.renderClassManager;
    if ('state' in h) state = h.state;
    if ('_cmCloseStdMenus' in h) _cmCloseStdMenus = h._cmCloseStdMenus;
    if ('cmAddTag' in h) cmAddTag = h.cmAddTag;
    if ('cmCancelCreate' in h) cmCancelCreate = h.cmCancelCreate;
    if ('cmCompReviewApply' in h) cmCompReviewApply = h.cmCompReviewApply;
    if ('cmCompReviewCancel' in h) cmCompReviewCancel = h.cmCompReviewCancel;
    if ('cmCompReviewPick' in h) cmCompReviewPick = h.cmCompReviewPick;
    if ('cmCompReviewShowSame' in h) cmCompReviewShowSame = h.cmCompReviewShowSame;
    if ('cmCompReviewToggle' in h) cmCompReviewToggle = h.cmCompReviewToggle;
    if ('cmCreateToggle' in h) cmCreateToggle = h.cmCreateToggle;
    if ('cmDeleteStd' in h) cmDeleteStd = h.cmDeleteStd;
    if ('cmDeleteTag' in h) cmDeleteTag = h.cmDeleteTag;
    if ('cmDeleteWithdrawn' in h) cmDeleteWithdrawn = h.cmDeleteWithdrawn;
    if ('cmIcanAdd' in h) cmIcanAdd = h.cmIcanAdd;
    if ('cmIcanDelete' in h) cmIcanDelete = h.cmIcanDelete;
    if ('cmIcanEdit' in h) cmIcanEdit = h.cmIcanEdit;
    if ('cmLevelsCancel' in h) cmLevelsCancel = h.cmLevelsCancel;
    if ('cmLevelsDraft' in h) cmLevelsDraft = h.cmLevelsDraft;
    if ('cmLevelsEdit' in h) cmLevelsEdit = h.cmLevelsEdit;
    if ('cmLevelsSave' in h) cmLevelsSave = h.cmLevelsSave;
    if ('cmReenrolStudent' in h) cmReenrolStudent = h.cmReenrolStudent;
    if ('cmRelinkCancel' in h) cmRelinkCancel = h.cmRelinkCancel;
    if ('cmRelinkNext' in h) cmRelinkNext = h.cmRelinkNext;
    if ('cmSelectClass' in h) cmSelectClass = h.cmSelectClass;
    if ('cmStartCreate' in h) cmStartCreate = h.cmStartCreate;
    if ('cmStartRelink' in h) cmStartRelink = h.cmStartRelink;
    if ('cmStdCodeLive' in h) cmStdCodeLive = h.cmStdCodeLive;
    if ('cmStdEditWording' in h) cmStdEditWording = h.cmStdEditWording;
    if ('cmStdFinishWording' in h) cmStdFinishWording = h.cmStdFinishWording;
    if ('cmStdLabelLive' in h) cmStdLabelLive = h.cmStdLabelLive;
    if ('cmStdRestoreWording' in h) cmStdRestoreWording = h.cmStdRestoreWording;
    if ('cmStdToggleMenu' in h) cmStdToggleMenu = h.cmStdToggleMenu;
    if ('cmToggleStdCard' in h) cmToggleStdCard = h.cmToggleStdCard;
    if ('cmToggleStdFolder' in h) cmToggleStdFolder = h.cmToggleStdFolder;
    if ('cmUpdateStdCode' in h) cmUpdateStdCode = h.cmUpdateStdCode;
    if ('cmUpdateStdLabel' in h) cmUpdateStdLabel = h.cmUpdateStdLabel;
    if ('cmUpdateTagLabel' in h) cmUpdateTagLabel = h.cmUpdateTagLabel;
    if ('cmUpdateTagText' in h) cmUpdateTagText = h.cmUpdateTagText;
    if ('cwGradeInput' in h) cwGradeInput = h.cwGradeInput;
  }

  /* ── Action dispatcher (called from parent's _handleClick) ── */
  function handleAction(action: string, el: FvActionEl, e: FvDomEvent<MouseEvent> | null | undefined) {
    state._cmKeepFocusSel = null;
    // Any click other than on a card's More button closes its open menu.
    if (action !== 'cmStdMenu') _cmCloseStdMenus();
    if (action !== 'cmRosterDesigOpen') _cmCloseRosterPicker();
    if (/^sq[A-Z]/.test(action) && typeof CmQuestionnaires !== 'undefined')
      return CmQuestionnaires.handleAction(action, el);
    if (/^sp[A-Z]/.test(action) && _cmTabShown('student-page', state.cmSelectedCourse))
      return CmStudentPage.handleAction(action, el);
    if (/^cmTerm[A-Z]/.test(action) && CmTerms.handleAction(action, el)) return true;
    if (/^cmPts[A-Z]/.test(action) && CmPtsEdit.handleAction(action, el)) return true;
    var handlers: Record<string, () => void> = {
      openClassManager: function () {
        openClassManager();
      },
      closeClassManager: function () {
        closeClassManager();
      },
      cmStartCreate: function () {
        cmStartCreate();
      },
      cmOpenDemoMode: function () {
        cmOpenDemoMode();
      },
      cmCancelCreate: function () {
        cmCancelCreate();
      },
      cmSelectClass: function () {
        cmSelectClass(el.dataset.cid);
      },
      cmRemoveStudent: function () {
        cmRemoveStudent(el.dataset.sid);
      },
      cmOpenStudentPage: function () {
        cmOpenStudentPage(el.dataset.sid);
      },
      cmRosterSort: function () {
        cmRosterSort(el.dataset.sort);
      },
      cmRosterDesigOpen: function () {
        cmRosterDesigOpen(el);
      },
      cmRosterDesigAdd: function () {
        cmRosterDesigAdd(el.dataset.sid, el.dataset.code);
      },
      cmRosterDesigRemove: function () {
        cmRosterDesigRemove(el.dataset.sid, el.dataset.code);
      },
      cmReenrolStudent: function () {
        cmReenrolStudent(el.dataset.sid);
      },
      cmDeleteWithdrawn: function () {
        cmDeleteWithdrawn(el.dataset.sid);
      },
      cmCancelStudent: function () {
        cmCloseAddStudent();
      },
      cmSaveStudent: function () {
        cmSaveStudent(false);
      },
      cmSaveStudentAndAnother: function () {
        cmSaveStudent(true);
      },
      cmShowAddStudent: function () {
        cmShowAddStudent();
      },
      cmImportRoster: function () {
        cmImportRoster();
      },
      cmChooseRosterFile: function () {
        cmChooseRosterFile();
      },
      cmCloseImportFormat: function () {
        cmCloseImportFormat();
      },
      cmConfirmImport: function () {
        cmConfirmImport();
      },
      cmCancelImport: function () {
        cmCancelImport();
      },
      cmImportPick: function () {
        _cmCloseStdMenus();
        cmImportPick(el.dataset.col, el.dataset.field);
      },
      cmImportDateOrder: function () {
        cmImportDateOrder(el.dataset.col, el.dataset.order);
      },
      cmImportShowColumns: function () {
        cmImportShowColumns();
      },
      cmImportShowAll: function () {
        cmImportShowAll();
      },
      cmImportChooseNames: function () {
        cmImportChooseNames();
      },
      cmImportShowBlanks: function () {
        cmImportShowBlanks();
      },
      cmCloseImportDone: function () {
        cmCloseImportDone();
      },
      cmUndoImport: function () {
        cmUndoImport();
      },
      cmSetGradingSystem: function () {
        cmSetGradingSystem(el.dataset.value);
      },
      cmSetCalcMethod: function () {
        cmSetCalcMethod(el.dataset.value);
      },
      cmSetRoundPercent: function () {
        cmSetRoundPercent(el.dataset.value);
      },
      cmSetLevelOrder: function () {
        cmSetLevelOrder(el.dataset.value);
      },
      cmCatAdd: function () {
        cmCatAdd();
      },
      cmCatNoticeDone: function () {
        cmCatNoticeDone();
      },
      cmCatCopyFrom: function () {
        cmOpenSetupCopy({ mode: 'from', only: 'categories' });
      },
      cmCopySetup: function () {
        cmOpenSetupCopy({});
      },
      cmPointsScaleReset: function () {
        cmResetPointsScale();
      },
      cmPointsScaleMatch: function () {
        cmMatchPointsScale();
      },
      cmPointsScaleBc: function () {
        cmBcPointsScale();
      },
      cmCatSave: function () {
        cmCatSave();
      },
      cmCatDelete: function () {
        cmCatDelete(parseInt(el.dataset.idx, 10));
      },
      cmCatMoveCancel: function () {
        cmCatMoveCancel();
      },
      cmCatMoveDelete: function () {
        cmCatMoveDelete(parseInt(el.dataset.idx, 10));
      },
      cmCatAssignUncategorized: function () {
        cmCatAssignUncategorized();
      },
      cmToggleColorPalette: function () {
        cmToggleColorPalette(el);
      },
      cmPickColor: function () {
        cmPickColor(el);
      },
      cmDeleteSubject: function () {
        cmDeleteSubject(el.dataset.subid);
      },
      cmAddSubject: function () {
        cmAddSubject();
      },
      cmDeleteStd: function () {
        cmDeleteStd(el.dataset.secid);
      },
      cmDeleteTag: function () {
        cmDeleteTag(el.dataset.secid, el.dataset.tagid);
      },
      cmAddTag: function () {
        cmAddTag(el.dataset.secid);
      },
      cmAddStd: function () {
        cmAddStd();
      },
      cmStartRelink: function () {
        cmStartRelink(el.dataset.cid);
      },
      cmDuplicateCourse: function () {
        cmDuplicateCourse(el.dataset.cid);
      },
      cmDownloadBackup: function () {
        cmDownloadBackup(el.dataset.cid);
      },
      cmRestoreBackup: function () {
        cmRestoreBackup();
      },
      cmToggleArchive: function () {
        cmToggleArchive(el.dataset.cid);
      },
      cmDeleteCourse: function () {
        cmDeleteCourse(el.dataset.cid);
      },
      cwSelectGrade: function () {
        cwSelectGrade(parseInt(el.dataset.grade, 10));
      },
      cwToggleCourse: function () {
        cwToggleCourse(el.dataset.tag);
      },
      cwSkipToCustom: function () {
        cwSkipToCustom();
      },
      cwGoToStep2: function () {
        cwGoToStep2();
      },
      cwTogglePreset: function () {
        cwTogglePreset(el.dataset.tag);
      },
      cwFolderAll: function () {
        cwFolderSet(el.dataset.tag, parseInt(el.dataset.idx, 10), true);
      },
      cwFolderNone: function () {
        cwFolderSet(el.dataset.tag, parseInt(el.dataset.idx, 10), false);
      },
      cwOpenRow: function () {
        cwOpenRow(el.dataset.row);
      },
      cwGoBack: function () {
        cwGoBack();
      },
      cwFinishCreate: function () {
        cwFinishCreate();
      },
      cmAddCompGroup: function () {
        cmAddCompGroup();
      },
      cmDeleteCompGroup: function () {
        cmDeleteCompGroup(el.dataset.grpid);
      },
      cmToggleStdCard: function () {
        cmToggleStdCard(el.dataset.secid);
      },
      cmStdHelp: function () {
        cmShowStdHelp(el.dataset.secid);
      },
      cmStdMenu: function () {
        cmStdToggleMenu(el as import('../types/strict/L4-27').StdMenuButton);
      },
      cmSetTab: function () {
        cmSetTab(el.dataset.tab);
      },
      cmOpenGradebook: function () {
        cmOpenGradebook(el.dataset.cid);
      },
      cmStdEditWording: function () {
        cmStdEditWording(el.dataset.secid);
      },
      cmLevelsEdit: function () {
        cmLevelsEdit(el.dataset.secid);
      },
      cmLevelsCancel: function () {
        cmLevelsCancel(el.dataset.secid);
      },
      cmLevelsSave: function () {
        cmLevelsSave(el.dataset.secid);
      },
      cmStdRestoreWording: function () {
        cmStdRestoreWording(el.dataset.secid);
      },
      cmIcanDelete: function () {
        cmIcanDelete(el.dataset.secid, Number(el.dataset.idx));
      },
      cmFolderCountChoice: function () {
        cmFolderCountChoice(el.dataset.grpid, el.dataset.value);
      },
      cmToggleStdFolder: function () {
        cmToggleStdFolder(el.dataset.uid);
      },
      cmOpenGroupColorPop: function () {
        cmOpenGroupColorPop(el);
      },
      cmBlockChip: function () {
        blockChipSelect(el);
        if (el.dataset.picker === 'cm-block') cmUpdateField('block', el.dataset.val || '');
        if (el.dataset.picker === 'cm-new-block') {
          state.cwStep2Block = el.dataset.val || '';
          _cwRailSync();
        }
      },
      cmCreateToggle: function () {
        cmCreateToggle(el, el.dataset.group);
        var dp = document.getElementById('cm-cg-decay');
        if (dp) dp.style.display = 'none';
      },
      cmCreateToggleDecay: function () {
        cmCreateToggle(el, el.dataset.group);
        (document.getElementById('cm-cg-decay') as HTMLElement).style.display =
          el.classList.contains('active') && el.dataset.val === 'decayingAvg' ? '' : 'none';
      },
      cmRelinkCancel: function () {
        cmRelinkCancel();
      },
      cmRelinkNext: function () {
        cmRelinkNext();
      },
      cmCompSelectStart: function () {
        cmCompSelectStart();
      },
      cmCompSelectDone: function () {
        cmCompSelectDone();
      },
      cmCompSelectAll: function () {
        cmCompSelectAll();
      },
      cmCompMove: function () {
        cmCompMove(el.dataset.grpid);
      },
      cmCompRemoveSelected: function () {
        cmCompRemoveSelected();
      },
      cmCompExport: function () {
        cmCompExport();
      },
      cmCompImport: function () {
        cmCompImport();
      },
      cmCompReviewShowSame: function () {
        cmCompReviewShowSame();
      },
      cmCompReviewCancel: function () {
        cmCompReviewCancel();
      },
      cmCompReviewApply: function () {
        cmCompReviewApply();
      },
    };
    // A folder's Counts as One switch sits on its header. A click there is
    // the switch's own: the folder stays as it is, and the click isn't
    // cancelled, which would undo the switch.
    if (action === 'cmToggleStdFolder' && e && e.target && e.target.closest && e.target.closest('.cm-folder-count'))
      return true;
    if (handlers[action]) {
      if (el.tagName !== 'SELECT' && e) e.preventDefault();
      CmPctEdit.press(action, el, handlers[action]);
      return true;
    }
    return false;
  }

  function handleInput(el: FvActionEl) {
    if (el.dataset.actionInput === 'cwNameInput') {
      cwNameInput(el);
      return true;
    }
    if (el.dataset.actionInput === 'cmRosterSearch') {
      cmRosterSearch(el.value);
      return true;
    }
    if (el.dataset.actionInput === 'cmBlockOtherInput') {
      blockOtherInput(el as import('../types/strict/L4-27').BlockPickerInput);
      if (el.dataset.picker === 'cm-new-block') {
        state.cwStep2Block = readBlockPicker('cm-new-block');
        _cwRailSync();
      }
      return true;
    }
    if (el.dataset.actionInput === 'cmPtsLive') {
      cmPtsLive(el);
      return true;
    }
    if (el.dataset.actionInput === 'cmDecaySlider') {
      cmUpdateDecay(el.value);
      return true;
    }
    if (el.dataset.actionInput === 'cwFind') {
      cwFindInput(el.value);
      return true;
    }
    if (el.dataset.actionInput === 'cwGradeInput') {
      cwGradeInput(el.value);
      return true;
    }
    if (el.dataset.actionInput === 'cmCreateDecaySlider') {
      var dv = document.getElementById('cm-cg-decay-val');
      if (dv) dv.textContent = el.value + '%';
      return true;
    }
    if (el.dataset.actionInput === 'cmCatWeightLive') {
      cmCatWeightLive(parseInt(el.dataset.idx, 10), el.value);
      return true;
    }
    if (el.dataset.actionInput === 'cmCatNameLive') {
      cmCatNameLive(parseInt(el.dataset.idx, 10), el.value);
      return true;
    }
    if (el.dataset.actionInput === 'cmStdCodeLive') {
      cmStdCodeLive(el.dataset.secid, el.value);
      return true;
    }
    if (el.dataset.actionInput === 'cmLevelsDraft') {
      cmLevelsDraft(el.dataset.secid, Number(el.dataset.level), el.value);
      return true;
    }
    if (el.dataset.actionInput === 'cmStdLabelLive') {
      cmStdLabelLive(el.dataset.secid, el.value);
      return true;
    }
    if (el.dataset.actionInput === 'cmTermLive') {
      cmTermLive(parseInt(el.dataset.idx, 10), el.dataset.field as 'ends_on' | 'label' | 'starts_on', el.value);
      return true;
    }
    return false;
  }

  function handleChange(el: FvActionEl) {
    state._cmKeepFocusSel = _cmControlSelector(el);
    return _handleChange(el);
  }

  function _cmRestoreKeptFocus() {
    if (!state._cmKeepFocusSel) return;
    var active = document.activeElement;
    if (active && active !== document.body) return;
    var again = document.querySelector(state._cmKeepFocusSel) as HTMLElement | null;
    if (again && typeof again.focus === 'function') again.focus({ preventScroll: true });
  }

  function _cmControlSelector(el: FvActionEl | null | undefined) {
    if (!el || !el.tagName || typeof CSS === 'undefined' || !CSS.escape) return null;
    var keep = el.tagName === 'SELECT' || (el.tagName === 'INPUT' && (el.type === 'checkbox' || el.type === 'radio'));
    if (!keep) return null;
    if (el.id) return '#' + CSS.escape(el.id);
    var attrs = el.attributes || [];
    var parts = [];
    for (var i = 0; i < attrs.length; i++) {
      var n = attrs[i].name;
      if (n.indexOf('data-') === 0 || n === 'name' || (n === 'value' && el.type === 'radio'))
        parts.push('[' + n + '="' + CSS.escape(attrs[i].value) + '"]');
    }
    return parts.length ? el.tagName.toLowerCase() + parts.join('') : null;
  }

  function _handleChange(el: FvActionEl) {
    if (
      typeof CmQuestionnaires !== 'undefined' &&
      CmQuestionnaires.handleChange(el as import('../types/strict/L4-27').QuestionnaireControl)
    )
      return true;
    if (_cmTabShown('student-page', state.cmSelectedCourse) && CmStudentPage.handleChange(el)) return true;
    if (el.dataset.actionChange === 'cmCSV') {
      cmHandleCSV(el);
      return true;
    }
    if (el.dataset.actionChange === 'cmCompCSV') {
      cmCompCSV(el);
      return true;
    }
    if (el.dataset.actionChange === 'cmCompToggle') {
      cmCompToggle(el.dataset.secid, el.checked);
      return true;
    }
    if (el.dataset.actionChange === 'cmCompReviewToggle') {
      cmCompReviewToggle(Number(el.dataset.idx), el.checked);
      return true;
    }
    if (el.dataset.actionChange === 'cmCompReviewPick') {
      cmCompReviewPick(el.dataset.group, Number(el.dataset.idx), el.dataset.pick);
      return true;
    }
    if (el.dataset.actionChange === 'cmImportToggle') {
      cmImportToggle(el.dataset.kind as import('../types/strict/L4-27').ImportKind, Number(el.dataset.idx), el.checked);
      return true;
    }
    if (el.dataset.actionChange === 'cmImportToggleAll') {
      cmImportToggleAll(el.checked);
      return true;
    }
    if (el.dataset.actionChange === 'cmImportFix') {
      cmImportFix(el.dataset.line, el.dataset.field, el.value);
      return true;
    }
    if (el.dataset.actionChange === 'cmCheckStudent') {
      cmCheckStudent(el.value);
      return true;
    }
    if (el.dataset.actionChange === 'cmRoundPercentSelect') {
      cmRoundPercentSelect(el.value);
      return true;
    }
    // Letting go of the decay slider saves it and redraws the examples and the student check.
    if (el.dataset.actionChange === 'cmDecayCommit') {
      cmSaveDecay(el.value);
      renderClassManager();
      return true;
    }
    if (el.dataset.actionChange === 'cmTermSchool') {
      cmTermSchool(el.value);
      return true;
    }
    if (el.dataset.actionChange === 'cmSubjectColor') {
      cmUpdateSubjectColor(el.dataset.subid, el.value);
      return true;
    }
    if (el.dataset.actionChange === 'cmStdSubject') {
      cmUpdateStdSubject(el.dataset.secid, el.value);
      return true;
    }
    if (el.dataset.actionChange === 'cmStdColor') {
      cmUpdateStdColor(el.dataset.secid, el.value);
      return true;
    }
    if (el.dataset.actionChange === 'cmRecentLimit') {
      cmSetRecentLimit(el.value);
      return true;
    }
    if (el.dataset.actionChange === 'cmFoldersCountAsOne') {
      // How Folders Count's two choices.
      cmSetFoldersCountAsOne(el.type === 'radio' ? el.value === 'folder' : el.checked);
      return true;
    }
    if (el.dataset.actionChange === 'cwCompToggle') {
      cwCompToggle(el.dataset.key, el.checked);
      return true;
    }
    if (el.dataset.actionChange === 'cmCoursesCountEqually') {
      cmSetCoursesCountEqually(el.checked);
      return true;
    }
    if (el.dataset.actionChange === 'cmFolderCountsAsOne') {
      cmSetFolderCountsAsOne(el.dataset.grpid, el.checked);
      return true;
    }
    if (el.dataset.actionChange === 'cmCatMode') {
      cmCatMode(parseInt(el.dataset.idx, 10), el.value);
      return true;
    }
    if (el.dataset.actionChange === 'cmPointsScale') {
      cmSavePointsScale(el);
      return true;
    }
    if (el.dataset.actionChange === 'cmStdGroup') {
      cmUpdateStdGroup(el.dataset.secid, el.value);
      return true;
    }
    if (el.dataset.actionChange === 'cmImportMap') {
      cmImportMap(el.dataset.col, el.value);
      return true;
    }
    if (el.dataset.actionChange === 'cmRosterEll') {
      cmRosterEll(el as import('../types/strict/L4-27').RosterBox);
      return true;
    }
    return false;
  }

  // Enter in an Add/Edit Student field saves, as the Save button does.
  // In the starter editor Enter saves and Escape cancels.
  function handleKeydown(e: FvDomEvent<KeyboardEvent> & { target: FvActionEl }) {
    var el = e.target;
    if (e.key === 'Escape' && _cmCloseStdMenus()) {
      var wrap = el && el.closest && el.closest('.cm-std-menu-wrap');
      var opener = (wrap && wrap.querySelector('[aria-haspopup="menu"]')) as HTMLElement | null;
      if (opener) opener.focus();
      e.preventDefault();
      return true;
    }
    if (e.key === 'Escape' && _cmCloseRosterPicker()) {
      e.preventDefault();
      return true;
    }
    if (e.key === 'Escape' && el && el.closest && el.closest('#cm-add-student-form') && cmCloseAddStudent()) {
      e.preventDefault();
      return true;
    }
    if (_cmRosterKeydown(e)) return true;
    if (CmPtsEdit.keydown(e) || CmGradingBars.keydown(e)) return true;
    // A course row in New Class or Re-link ticks with Space or Enter, and
    // keeps the focus through the redraw so the next row is one Tab away.
    if (
      el &&
      el.classList &&
      el.classList.contains('cw-course-item') &&
      (e.key === ' ' || e.key === 'Enter') &&
      !e.isComposing
    ) {
      e.preventDefault();
      var courseTag = el.dataset.tag;
      el.click();
      var again = document.querySelector('.cw-course-item[data-tag="' + CSS.escape(courseTag) + '"]');
      if (again) (again as HTMLElement).focus();
      return true;
    }
    // Arrow keys move between the class tabs, as in any tab list.
    if (el && el.classList && el.classList.contains('cm-tab') && (e.key === 'ArrowRight' || e.key === 'ArrowLeft')) {
      const ids = _cmShownTabs(state.cmSelectedCourse).map(t => t.id);
      var at = ids.indexOf(el.dataset.tab);
      var next = ids[(at + (e.key === 'ArrowRight' ? 1 : ids.length - 1)) % ids.length];
      e.preventDefault();
      CmPctEdit.leave(() => cmSetTab(next));
      return true;
    }
    if (el && el.classList && !e.isComposing && e.key === 'Enter' && !e.shiftKey) {
      // Enter adds the typed I Can statement, or ends an edit to one.
      if (el.classList.contains('cm-ican-new')) {
        e.preventDefault();
        var typed = el.value;
        el.value = ''; // so the blur that follows the redraw adds nothing twice
        cmIcanAdd(el.dataset.secid, typed);
        return true;
      }
      if (el.classList.contains('cm-ican-text')) {
        e.preventDefault();
        el.blur();
        return true;
      }
    }
    if (e.key !== 'Enter' || e.isComposing) return false;
    if (!el || el.tagName !== 'INPUT' || el.type === 'checkbox') return false;
    if (!el.closest || !el.closest('#cm-add-student-form')) return false;
    e.preventDefault();
    cmSaveStudent(true);
    return true;
  }

  function handleBlur(el: FvActionEl) {
    if (typeof CmQuestionnaires !== 'undefined' && CmQuestionnaires.handleBlur(el)) return true;
    if (_cmTabShown('student-page', state.cmSelectedCourse) && CmStudentPage.handleBlur(el)) return true;
    if (el.dataset.actionBlur === 'cmRosterField') {
      cmRosterField(el as import('../types/strict/L4-27').RosterBox);
      return true;
    }
    if (el.dataset.actionBlur === 'cmBlockOtherBlur') {
      var typed = normalizeCourseBlock(el.value);
      var cur = normalizeCourseBlock(
        COURSES[state.cmSelectedCourse as string] && COURSES[state.cmSelectedCourse as string].block,
      );
      var isChip = COURSE_BLOCK_CHOICES.indexOf(cur) >= 0;
      // Leaving the box empty keeps a chosen chip; a typed label replaces it.
      if (typed) cmUpdateField('block', typed);
      else if (!isChip && cur) cmUpdateField('block', '');
      return true;
    }
    if (el.dataset.actionBlur === 'cmUpdateName') {
      cmUpdateField('name', el.value, el);
      return true;
    }
    if (el.dataset.actionBlur === 'cmUpdateGrade') {
      cmUpdateField('gradeLevel', el.value);
      return true;
    }
    if (el.dataset.actionBlur === 'cmUpdateDesc') {
      cmUpdateField('description', el.value);
      return true;
    }
    // Late Work Policy — empty becomes null (matches Phoneox `value || null`
    // pattern, so blanking the textarea clears the server-side column).
    if (el.dataset.actionBlur === 'cmLateWorkPolicy') {
      var _lp = (el.value || '').trim();
      cmUpdateField('lateWorkPolicy', _lp || null);
      return true;
    }
    if (el.dataset.actionBlur === 'cmCompGroupName') {
      cmUpdateCompGroupName(el.dataset.grpid, el.value);
      return true;
    }
    if (el.dataset.actionBlur === 'cmSubjectName') {
      cmUpdateSubjectName(el.dataset.subid, el.value);
      return true;
    }
    if (el.dataset.actionBlur === 'cmStdCode') {
      cmUpdateStdCode(el.dataset.secid, el.value);
      return true;
    }
    if (el.dataset.actionBlur === 'cmStdName') {
      cmUpdateStdName(el.dataset.secid, el.value);
      return true;
    }
    if (el.dataset.actionBlur === 'cmStdLabel') {
      cmUpdateStdLabel(el.dataset.secid, el.value);
      return true;
    }
    if (el.dataset.actionBlur === 'cmStdText') {
      cmStdFinishWording(el.dataset.secid, el.value);
      return true;
    }
    if (el.dataset.actionBlur === 'cmIcanAdd') {
      // Typed but never pressed Enter: keep the statement anyway.
      if (el.value.trim()) cmIcanAdd(el.dataset.secid, el.value);
      return true;
    }
    if (el.dataset.actionBlur === 'cmIcanEdit') {
      cmIcanEdit(el.dataset.secid, Number(el.dataset.idx), el.value);
      return true;
    }
    if (el.dataset.actionBlur === 'cmTagLabel') {
      cmUpdateTagLabel(el.dataset.secid, el.dataset.tagid, el.value);
      return true;
    }
    if (el.dataset.actionBlur === 'cmTagText') {
      cmUpdateTagText(el.dataset.secid, el.dataset.tagid, el.value);
      return true;
    }
    return false;
  }

  return {
    configure: configure,
    _cmRestoreKeptFocus: _cmRestoreKeptFocus,
    handleAction: handleAction,
    handleBlur: handleBlur,
    handleChange: handleChange,
    handleInput: handleInput,
    handleKeydown: handleKeydown,
  };
})();

window.CmDispatch = CmDispatch; // bridge until the classic files that read it import it

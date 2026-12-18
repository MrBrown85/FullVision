// What teacher/ui.ts sets for other files to use through its bridge, as the type check sees it: the module's own
// types (docs/plans/es-modules-plan.md, "The Bridge", rule 3). Deleted with the bridge.
declare var closeColorPop: typeof import('../../../teacher/ui.ts').closeColorPop;
declare var openColorPop: typeof import('../../../teacher/ui.ts').openColorPop;
declare var sanitizeHtml: typeof import('../../../teacher/ui.ts').sanitizeHtml;
declare var printPageCss: typeof import('../../../teacher/ui.ts').printPageCss;
declare var setPrintMode: typeof import('../../../teacher/ui.ts').setPrintMode;
declare var clearPrintMode: typeof import('../../../teacher/ui.ts').clearPrintMode;
declare var printFileName: typeof import('../../../teacher/ui.ts').printFileName;
declare var printClassName: typeof import('../../../teacher/ui.ts').printClassName;
declare var setPrintTitle: typeof import('../../../teacher/ui.ts').setPrintTitle;
declare var printThen: typeof import('../../../teacher/ui.ts').printThen;
declare var helpIsOpen: typeof import('../../../teacher/ui.ts').helpIsOpen;
declare var _panelMotionOK: typeof import('../../../teacher/ui.ts')._panelMotionOK;
declare var _panelOnSettled: typeof import('../../../teacher/ui.ts')._panelOnSettled;
declare var _helpSlide: typeof import('../../../teacher/ui.ts')._helpSlide;
declare var setHelpOpen: typeof import('../../../teacher/ui.ts').setHelpOpen;
declare var reportBrowserText: typeof import('../../../teacher/ui.ts').reportBrowserText;
declare var openReportProblem: typeof import('../../../teacher/ui.ts').openReportProblem;
declare var shortcutKeys: typeof import('../../../teacher/ui.ts').shortcutKeys;
declare var renderDock: typeof import('../../../teacher/ui.ts').renderDock;
declare var refreshSyncStatusUI: typeof import('../../../teacher/ui.ts').refreshSyncStatusUI;
declare var _getLocalStorageKeys: typeof import('../../../teacher/ui.ts')._getLocalStorageKeys;
declare var _getStoredAuthEmail: typeof import('../../../teacher/ui.ts')._getStoredAuthEmail;
declare var queueSessionExpiredRetry: typeof import('../../../teacher/ui.ts').queueSessionExpiredRetry;
declare var _populateDockUser: typeof import('../../../teacher/ui.ts')._populateDockUser;
declare var segAttr: typeof import('../../../teacher/ui.ts').segAttr;
declare var segSelect: typeof import('../../../teacher/ui.ts').segSelect;
declare var renderBreadcrumb: typeof import('../../../teacher/ui.ts').renderBreadcrumb;
declare var renderStudentHeader: typeof import('../../../teacher/ui.ts').renderStudentHeader;
declare var _avatarColor: typeof import('../../../teacher/ui.ts')._avatarColor;
declare var _rosterSortMode: typeof import('../../../teacher/ui.ts')._rosterSortMode;
declare var _sortedRoster: typeof import('../../../teacher/ui.ts')._sortedRoster;
declare var renderSidebar: typeof import('../../../teacher/ui.ts').renderSidebar;
declare var refreshSidebarGrades: typeof import('../../../teacher/ui.ts').refreshSidebarGrades;
declare var fillSidebarBadges: typeof import('../../../teacher/ui.ts').fillSidebarBadges;
declare var setSidebarAnnotator: typeof import('../../../teacher/ui.ts').setSidebarAnnotator;
declare var filterRoster: typeof import('../../../teacher/ui.ts').filterRoster;
declare var _rosterScroll: typeof import('../../../teacher/ui.ts')._rosterScroll;
declare var _rememberRosterScroll: typeof import('../../../teacher/ui.ts')._rememberRosterScroll;
declare var _restoreRosterScroll: typeof import('../../../teacher/ui.ts')._restoreRosterScroll;
declare var refreshRosterRows: typeof import('../../../teacher/ui.ts').refreshRosterRows;
declare var refreshSidebar: typeof import('../../../teacher/ui.ts').refreshSidebar;
declare var _sidebarIsVisible: typeof import('../../../teacher/ui.ts')._sidebarIsVisible;
declare var _sidebarIsOverlay: typeof import('../../../teacher/ui.ts')._sidebarIsOverlay;
declare var toggleSidebar: typeof import('../../../teacher/ui.ts').toggleSidebar;
declare var setSidebarOverlay: typeof import('../../../teacher/ui.ts').setSidebarOverlay;
declare var applySidebarState: typeof import('../../../teacher/ui.ts').applySidebarState;
declare var initSidebarToggle: typeof import('../../../teacher/ui.ts').initSidebarToggle;
declare var showUndoToast: typeof import('../../../teacher/ui.ts').showUndoToast;
declare var executeUndo: typeof import('../../../teacher/ui.ts').executeUndo;
declare var dismissUndoToast: typeof import('../../../teacher/ui.ts').dismissUndoToast;
declare var showSyncToast: typeof import('../../../teacher/ui.ts').showSyncToast;
declare var dismissSyncToast: typeof import('../../../teacher/ui.ts').dismissSyncToast;
declare var rerenderKeeping: typeof import('../../../teacher/ui.ts').rerenderKeeping;
declare var scoreStatusMarker: typeof import('../../../teacher/ui.ts').scoreStatusMarker;
declare var showConfirm: typeof import('../../../teacher/ui.ts').showConfirm;
declare var copyStudentEmail: typeof import('../../../teacher/ui.ts').copyStudentEmail;
declare var copyTextToClipboard: typeof import('../../../teacher/ui.ts').copyTextToClipboard;
declare var UI: typeof import('../../../teacher/ui.ts').UI;

// The open page's class switch: each page (page-dashboard.js, page-gradebook.js and the rest) sets it
// while it is open and deletes it on leaving; this file's class menu calls it.
interface Window {
  /** Set by the assignments and bulletins pages while open; the course switcher calls it. */
  _pageSwitchCourse?: (cid: string) => Promise<void>;
}

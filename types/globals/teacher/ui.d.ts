// What teacher/ui.js sets for other files to use, as the type check sees it.
// teacher/ui.js (not checked yet): a segmented button's state attributes.
declare function segAttr(on: boolean, role?: string): string;
// The sync toast (teacher/ui.js, not checked yet).
declare function showSyncToast(message: string, type?: string): void;
// The desktop sidebar and the confirm dialog (teacher/ui.js, not checked yet).
declare function renderSidebar(activeCourse: string, selectedStudentId?: string, onStudentClick?: string): string;
declare function initSidebarToggle(): void;
declare function showConfirm(
  title: string,
  message: string,
  okLabel?: string,
  okStyle?: string,
  onConfirm?: () => void,
  cancelLabel?: string,
): void;
declare function showConfirm(
  title: string,
  message: string,
  okLabel?: string,
  okStyle?: string,
  onConfirm?: () => void,
  cancelLabel?: string,
): void;
declare function segSelect(btn: Element): void; // teacher/ui.js
declare function showUndoToast(message: string, undoFn?: () => void, commitFn?: () => void, durationMs?: number): void;
declare function dismissUndoToast(): void;
declare function printClassName(course: unknown): string;
declare var closeColorPop: any;
declare var renderBreadcrumb: any;
declare var _avatarColor: any;
declare var openColorPop: any;
declare var refreshSidebarGrades: any;
declare var rerenderKeeping: any;
declare var printFileName: any;
declare var setPrintTitle: any;
// Set on window by teacher/ui.js; read by name in files not type-checked yet.
declare var UI: any;
// The open page's class switch: each page (page-dashboard.js, page-gradebook.js and the rest) sets it
// while it is open and deletes it on leaving; this file's class menu calls it.
declare var _pageSwitchCourse: any;

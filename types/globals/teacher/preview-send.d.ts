// What teacher/preview-send.js sets for other files to use through its bridge, as the type check sees it: the module's own
// types (docs/plans/es-modules-plan.md, "The Bridge", rule 3). Deleted with the bridge.
declare var StudentPage: typeof import('../../../teacher/preview-send.js').StudentPage;
declare var PreviewSend: typeof import('../../../teacher/preview-send.js').PreviewSend;

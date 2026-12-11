// What shared/html.js sets for other files to use through its bridge (docs/plans/es-modules-plan.md, "The Bridge",
// rule 3): the module's own types, so classic files are checked against the real functions. Deleted with the bridge.
declare var esc: typeof import('../../../shared/html.js').esc;
declare var icon16: typeof import('../../../shared/html.js').icon16;
declare var ICON16_GRIP: typeof import('../../../shared/html.js').ICON16_GRIP;
declare var html: typeof import('../../../shared/html.js').html;
declare var raw: typeof import('../../../shared/html.js').raw;
declare var setHtml: typeof import('../../../shared/html.js').setHtml;

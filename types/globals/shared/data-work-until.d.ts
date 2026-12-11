// What shared/data-work-until.js sets for other files to use through its bridge, as the type check sees it: the module's own
// types (docs/plans/es-modules-plan.md, "The Bridge", rule 3). Deleted with the bridge.
declare var untilNotBeforeDue: typeof import('../../../shared/data-work-until.js').untilNotBeforeDue;
declare var termLastDay: typeof import('../../../shared/data-work-until.js').termLastDay;
declare var lateWorkWindow: typeof import('../../../shared/data-work-until.js').lateWorkWindow;
declare var afterDueChoices: typeof import('../../../shared/data-work-until.js').afterDueChoices;
declare var afterDueTermDay: typeof import('../../../shared/data-work-until.js').afterDueTermDay;

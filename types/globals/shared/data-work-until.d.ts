// What shared/data-work-until.ts sets for other files to use through its bridge, as the type check sees it: the module's own
// types (docs/plans/es-modules-plan.md, "The Bridge", rule 3). Deleted with the bridge.
declare var untilNotBeforeDue: typeof import('../../../shared/data-work-until.ts').untilNotBeforeDue;
declare var termLastDay: typeof import('../../../shared/data-work-until.ts').termLastDay;
declare var lateWorkWindow: typeof import('../../../shared/data-work-until.ts').lateWorkWindow;
declare var afterDueChoices: typeof import('../../../shared/data-work-until.ts').afterDueChoices;
declare var afterDueTermDay: typeof import('../../../shared/data-work-until.ts').afterDueTermDay;

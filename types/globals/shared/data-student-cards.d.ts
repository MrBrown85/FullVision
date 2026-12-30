// What shared/data-student-cards.ts sets for other files to use through its bridge, as the type check sees it: the module's own
// types (docs/plans/es-modules-plan.md, "The Bridge", rule 3). Deleted with the bridge.
declare var _queuedCardWrites: typeof import('../../../shared/data-student-cards.ts')._queuedCardWrites;
declare var _demoCardsListed: typeof import('../../../shared/data-student-cards.ts')._demoCardsListed;
declare var _noteCardsWorkUntil: typeof import('../../../shared/data-student-cards.ts')._noteCardsWorkUntil;
declare var getCardsWorkUntil: typeof import('../../../shared/data-student-cards.ts').getCardsWorkUntil;

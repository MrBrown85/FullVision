// What shared/bulletins-refusals.ts sets for other files to use through its bridge, as the type check sees it: the module's own
// types (docs/plans/es-modules-plan.md, "The Bridge", rule 3). Deleted with the bridge.
declare var _bltToday: typeof import('../../../shared/bulletins-refusals.ts')._bltToday;
declare var BULLETIN_GENERAL: typeof import('../../../shared/bulletins-refusals.ts').BULLETIN_GENERAL;
declare var _BLT_REFUSALS: typeof import('../../../shared/bulletins-refusals.ts')._BLT_REFUSALS;
declare var _bltMessage: typeof import('../../../shared/bulletins-refusals.ts')._bltMessage;
declare var BULLETIN_LOST: typeof import('../../../shared/bulletins-refusals.ts').BULLETIN_LOST;

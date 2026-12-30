// What shared/data-work-kinds.ts sets for other files to use through its bridge, as the type check sees it: the module's own
// types (docs/plans/es-modules-plan.md, "The Bridge", rule 3). Deleted with the bridge.
declare var workKindsStored: typeof import('../../../shared/data-work-kinds.ts').workKindsStored;
declare var workKindsNone: typeof import('../../../shared/data-work-kinds.ts').workKindsNone;
declare var workKindsInto: typeof import('../../../shared/data-work-kinds.ts').workKindsInto;
declare var workKindsEntries: typeof import('../../../shared/data-work-kinds.ts').workKindsEntries;
declare var WorkKinds: typeof import('../../../shared/data-work-kinds.ts').WorkKinds;

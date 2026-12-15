// What shared/data-work-kinds.js sets for other files to use through its bridge, as the type check sees it: the module's own
// types (docs/plans/es-modules-plan.md, "The Bridge", rule 3). Deleted with the bridge.
declare var WORK_KINDS: typeof import('../../../shared/data-work-kinds.js').WORK_KINDS;
declare var workKindsOf: typeof import('../../../shared/data-work-kinds.js').workKindsOf;
declare var workKindsAnyOn: typeof import('../../../shared/data-work-kinds.js').workKindsAnyOn;
declare var workKindsStored: typeof import('../../../shared/data-work-kinds.js').workKindsStored;
declare var workKindsKnown: typeof import('../../../shared/data-work-kinds.js').workKindsKnown;
declare var workKindsAfter: typeof import('../../../shared/data-work-kinds.js').workKindsAfter;
declare var workKindsNone: typeof import('../../../shared/data-work-kinds.js').workKindsNone;
declare var workKindsInto: typeof import('../../../shared/data-work-kinds.js').workKindsInto;
declare var workKindsEntries: typeof import('../../../shared/data-work-kinds.js').workKindsEntries;
declare var WorkKinds: typeof import('../../../shared/data-work-kinds.js').WorkKinds;

// shared/data-work-kinds.js: the five kinds of work a piece takes (Photos, Files, Text Editor, Recording, Link), read
// from its Student Work answers as the server's public._work_takes reads its row.
type WorkKindsAnswer = { photos: boolean; files: boolean; writing: boolean; recording: boolean; link: boolean };

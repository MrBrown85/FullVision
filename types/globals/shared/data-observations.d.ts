// What shared/data-observations.ts sets for other files to use through its bridge, as the type check sees it: the module's own
// types (docs/plans/es-modules-plan.md, "The Bridge", rule 3). Deleted with the bridge.
declare var _observationsPayloadToBlob: typeof import('../../../shared/data-observations.ts')._observationsPayloadToBlob;
declare var _hydrateObservations: typeof import('../../../shared/data-observations.ts')._hydrateObservations;
declare var getQuickObs: typeof import('../../../shared/data-observations.ts').getQuickObs;
declare var saveQuickObs: typeof import('../../../shared/data-observations.ts').saveQuickObs;
declare var getStudentQuickObs: typeof import('../../../shared/data-observations.ts').getStudentQuickObs;
declare var getAllQuickObs: typeof import('../../../shared/data-observations.ts').getAllQuickObs;
declare var _STARTER_SCOPE: typeof import('../../../shared/data-observations.ts')._STARTER_SCOPE;
declare var _observationTemplatesFromServer: typeof import('../../../shared/data-observations.ts')._observationTemplatesFromServer;
declare var _foldClassStarters: typeof import('../../../shared/data-observations.ts')._foldClassStarters;
declare var getObservationTemplates: typeof import('../../../shared/data-observations.ts').getObservationTemplates;
declare var saveObservationTemplates: typeof import('../../../shared/data-observations.ts').saveObservationTemplates;
declare var saveCustomTags: typeof import('../../../shared/data-observations.ts').saveCustomTags;
declare var resolveTag: typeof import('../../../shared/data-observations.ts').resolveTag;
declare var upsertObservationTemplate: typeof import('../../../shared/data-observations.ts').upsertObservationTemplate;
declare var deleteObservationTemplate: typeof import('../../../shared/data-observations.ts').deleteObservationTemplate;

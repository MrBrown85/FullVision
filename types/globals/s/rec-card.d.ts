// What s/rec-card.js sets for other files to use through its bridge, as the type check sees it: the module's own
// types (docs/plans/es-modules-plan.md, "The Bridge", rule 3). Deleted with the bridge.
declare var RecCard: typeof import('../../../s/rec-card.js').RecCard;

// Globals for the recording cards, feedback and revision on the student page (docs/plans/audio-submissions-plan.md, slice A4).
// Declared here, read through types/globals.d.ts. The files are s/rec-card*.js, s/rec-feedback*.js and s/rec-revise*.js.
interface Window {
  RecCardModel: any;
  RecRevise: any;
  RecReviseView: any;
}

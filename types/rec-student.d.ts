// Globals for the rec-student slice (docs/plans/audio-submissions-plan.md). Declared here, read through types/globals.d.ts.
// The recording screens on the student page (s/rec*.js), and the three points other slices add themselves at:
//   RecFile.choiceHtml(ctx) / homeHtml(ctx) / insteadHtml(ctx) -> markup for "Choose an Audio File"
//   RecLink.choiceHtml(ctx)                                    -> markup for "Paste a Link"
//   RecEdit.open({ aid, partId })                              -> opens Edit a Part
// ctx is { aid: string, title: string }. Markup uses the classes sp-rec-choice-tint / sp-rec-choice-line and data-act names of its own.
interface Window {
  RecStudent: any;
  RecUi: any;
  RecPlay: any;
  RecSheet: any;
  RecScript: any;
  RecRecord: any;
  RecPress: any;
  RecListen: any;
  RecLink?: any;
}

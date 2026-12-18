// What teacher/report-feedback.ts sets for other files to use through its bridge, as the type check sees it: the module's own
// types (docs/plans/es-modules-plan.md, "The Bridge", rule 3). Deleted with the bridge.
// teacher/report-feedback-cards.ts adds the three card writers to it when it loads.
declare var ReportFeedback: typeof import('../../../teacher/report-feedback.ts').ReportFeedback & {
  cardHtml(
    item: import('../../../teacher/report-feedback-cards.ts').FbItem | null,
    opts: import('../../../teacher/report-feedback-cards.ts').FbOpts,
  ): string;
  observationsCardHtml(
    list: { date?: string; text?: string; tags?: string[] }[] | null,
    opts: import('../../../teacher/report-feedback-cards.ts').FbOpts,
  ): string;
  termCommentCardHtml(text: unknown, opts: import('../../../teacher/report-feedback-cards.ts').FbOpts): string;
};

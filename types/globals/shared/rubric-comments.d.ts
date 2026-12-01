// What shared/rubric-comments.js sets for other files to use, as the type check sees it.
declare var RubricComments: any;
interface Window {
  // The Comment Bank per rubric (shared/rubric-comments.js).
  RubricComments: {
    at(criterion: any, level: number): string[];
    all(criterion: any): { level: number; text: string }[];
    fill(text: string, firstName: string): string;
    slot(text: string, firstName: string): string;
    newPart(text: string, bankTexts: string[], firstName: string): string;
    uses(cid: string, rubricId: string, criterion: any): Record<string, number>;
    overallUses(cid: string, rubricId: string): Record<string, number>;
    lastTime(cid: string, sid: string, aid: string, criterion: any): { text: string; title: string } | null;
    addCriterionComment(cid: string, rubricId: string, criterionId: string, level: number, text: string): boolean;
    addOverallComment(cid: string, rubricId: string, text: string): boolean;
    MAX_TEXT: number;
    MAX_COMMENTS: number;
  };
}

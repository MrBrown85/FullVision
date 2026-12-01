// What shared/data-assessments.js sets for other files to use, as the type check sees it.
interface Window {
  // Set by the data files themselves (shared/data-assessments.js, data-roster.js).
  // Each resolves with undefined when it did nothing (no client or a bad id).
  duplicateAssessment(srcAssessmentId: string): Promise<RpcResult<'duplicate_assessment'> | undefined>;
  saveAssessmentTags(assessmentId: string, tagIds: string[]): Promise<RpcResult<'save_assessment_tags'> | undefined>;
  saveCollab(assessmentId: string, mode: unknown, config: unknown): Promise<RpcResult<'save_collab'> | undefined>;
}

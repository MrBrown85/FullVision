// What shared/data-roster.js sets for other files to use, as the type check sees it.
interface Window {
  reorderRoster(enrollmentIds: string[]): Promise<RpcResult<'reorder_roster'> | undefined>;
  bulkApplyPronouns(
    studentIds: string[],
    pronouns: string | null,
  ): Promise<RpcResult<'bulk_apply_pronouns'> | undefined>;
  importRosterCsv(cid: string, rows: unknown[]): Promise<RpcResult<'import_roster_csv'> | undefined>;
  setEnrollmentFlag(enrollmentId: string, flagged: unknown): Promise<RpcResult<'update_enrollment'> | undefined>;
}

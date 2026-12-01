// What shared/data-observations.js sets for other files to use, as the type check sees it.
interface Window {
  // Third batch of data files: what window.X = ... sets and what other files
  // define. Only the members the checked data files use are typed.
  createObservationRich(params: {
    courseId: string;
    body?: string;
    sentiment?: string | null;
    contextType?: string | null;
    assessmentId?: string | null;
    enrollmentIds?: string[];
    tagIds?: string[];
    customTagIds?: string[];
    localId?: string;
  }): Promise<RpcResult<'create_observation'> | undefined>;
  updateObservationRich(
    obId: string,
    patch: import('../../database').Json | null | undefined,
    joins?: { enrollmentIds?: string[]; tagIds?: string[]; customTagIds?: string[] },
  ): Promise<RpcResult<'update_observation'> | undefined>;
  upsertObservationTemplate(
    cid: string,
    payload: {
      id?: string | null;
      body?: string;
      defaultSentiment?: string | null;
      defaultContextType?: string | null;
      displayOrder?: number | string | null;
      defaultDims?: string[] | null;
    },
    options?: unknown,
  ): Promise<RpcResult<'upsert_observation_template'> | undefined>;
  deleteObservationTemplate(tplId: string): Promise<RpcResult<'delete_observation_template'> | undefined>;
  createCustomTag(cid: string, label: string): Promise<RpcResult<'create_custom_tag'> | undefined>;
}

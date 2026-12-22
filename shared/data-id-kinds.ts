// @ts-check
/* data-id-kinds.ts — Which parameter of which server call holds which kind of id.
   Moved from shared/data.ts with scripts/split/cut-module.mjs, as text, unchanged (docs/plans/data-split-map.md). */

/* The record kind each id parameter names. p_id goes by endpoint (_P_ID_KINDS). p_course_id is left out on purpose. */
export var _ID_PARAM_KINDS: Record<string, string> = {
  p_enrollment_id: 'student',
  p_enrollment_ids: 'student',
  p_assessment_id: 'assessment',
  p_assessment_ids: 'assessment',
  p_tag_id: 'tag',
  p_tag_ids: 'tag',
  p_section_id: 'section',
  p_subject_id: 'subject',
  p_competency_group_id: 'group',
  p_rubric_id: 'rubric',
  p_criterion_id: 'criterion',
  p_check_id: 'check',
  p_module_id: 'module',
  p_category_id: 'category',
  p_resource_id: 'resource',
  p_follow_up_of: 'observation',
};
export var _P_ID_KINDS: Record<string, string> = {
  update_assessment: 'assessment',
  delete_assessment: 'assessment',
  save_collab: 'assessment',
  save_assessment_tags: 'assessment',
  update_enrollment: 'student',
  // The person a student is. One whose enrol still waits is named by the row's local id (data-roster.js _personIdOf).
  update_student: 'person',
  upsert_subject: 'subject',
  delete_subject: 'subject',
  upsert_competency_group: 'group',
  delete_competency_group: 'group',
  upsert_section: 'section',
  delete_section: 'section',
  upsert_tag: 'tag',
  delete_tag: 'tag',
  upsert_rubric: 'rubric',
  delete_rubric: 'rubric',
  upsert_module: 'module',
  delete_module: 'module',
  upsert_category: 'category',
  delete_category: 'category',
  update_observation: 'observation',
  update_observation_follow_up: 'observation',
  delete_observation: 'observation',
  upsert_observation_template: 'observationTemplate',
  delete_observation_template: 'observationTemplate',
};
export var _LEARNING_MAP_KINDS: Record<string, boolean> = { subject: true, group: true, section: true, tag: true };

export function _paramKind(endpoint: string, name: string) {
  return name === 'p_id' ? _P_ID_KINDS[endpoint] || null : _ID_PARAM_KINDS[name] || null;
}

// The bridge: the classic files read these as globals until each imports them.
Object.assign(window, {
  _P_ID_KINDS,
  _paramKind,
});

import './setup.js';
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'fs';

describe('the gradebook and the server agree', () => {
  const sql = readFileSync('migrations/20261103_clear_score_keeps_comment.sql', 'utf-8');

  it('clear_score keeps a score row with a status, a comment or a Note for the Report', () => {
    expect(sql).toMatch(
      /status is not null\s+or nullif\(btrim\(comment\), ''\) is not null\s+or report_note is not null\s+into _id, _old_v, _old_s, _keep/,
    );
    expect(sql).toMatch(
      /if _keep then\s+update score set value = null, modifier = 0, updated_at = now\(\) where id = _id;\s+else\s+delete from score where id = _id;/,
    );
    // No delete of the score row by enrollment and assessment is left.
    expect(sql).not.toMatch(/delete from score\s+where enrollment_id/);
  });

  it('still clears the rubric and competency levels and writes the audit row', () => {
    expect(sql).toContain('perform _score_audit_diff(_id, _old_v, null, _old_s, _old_s);');
    expect(sql).toMatch(
      /delete from rubric_score where enrollment_id = p_enrollment_id and assessment_id = p_assessment_id;/,
    );
    expect(sql).toMatch(
      /delete from tag_score\s+where enrollment_id = p_enrollment_id and assessment_id = p_assessment_id;/,
    );
  });
});

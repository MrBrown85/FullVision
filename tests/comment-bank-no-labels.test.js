/**
 * No shared bank sentence names a competency by its bare label or quotes a
 * first-person I Can into the third-person comment (Colin's comment
 * standard; Nov 2). The 15 Next Step frames that did ({focus}: “{nextStep}”,
 * {focusLow}, {growthAreas}) are retired; the next step comes from the
 * bank's level step or the skill table. The label slots stay for a
 * teacher's own sentences (comment-personal.js), where the teacher typed the
 * label. Demo Mode (Science 8), both reports.
 */
import './setup.js';
import { describe, expect, it } from 'vitest';
import { COMMENT_BANK } from '../shared/comment-bank.js';

const LABEL_SLOTS = ['focus', 'focusLow', 'growthAreas', 'nextStep', 'rise', 'fall', 'selfStrong', 'selfLow'];

describe('no bare competency labels in the shared bank', () => {
  it('no shared sentence prints a label slot or a quoted I Can', () => {
    COMMENT_BANK.sentences.forEach(s => {
      LABEL_SLOTS.forEach(k => expect(s.text, s.id).not.toContain('{' + k + '}'));
    });
    ['g01', 'g03', 'g101', 'g104', 'g107', 'g201', 'g223'].forEach(id =>
      expect(
        COMMENT_BANK.sentences.some(s => s.id === id),
        id,
      ).toBe(false),
    );
  });
});

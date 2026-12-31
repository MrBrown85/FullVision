/* What each claim a bank sentence makes needs to be true. */
import { SKILL_CLAIMS } from './claims-of-skills.ts';
import { WORK_CLAIMS } from './claims-of-work.ts';

/* What each claim a bank sentence makes needs to be true, checked against
   the facts (not the context the draft was filled from). Each check reads
   the sentence's provenance: its values and the fact keys behind each
   slot. A claim with nothing to check fails. */
export const CLAIMS: Record<string, (pv: CbProv, f: CbFacts, ctx: CbCtx) => boolean> = {
  ...SKILL_CLAIMS,
  ...WORK_CLAIMS,
};

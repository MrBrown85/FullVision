// Check Before Adding, for whichever Mac page adds copies of work: the form's own rules give it (New Assessment), and Add
// From Another Class asks for it here.
import type { CopyPlan } from './classCopies.ts';
import type { Talk } from './talk.ts';

/** The plans with a category picked in each. Null for Don’t Add. */
type PlanCheck = (talk: Talk, plans: readonly CopyPlan[]) => Promise<readonly CopyPlan[] | null>;

let check: PlanCheck = async (_, plans) => Promise.resolve(plans);

export function givePlanCheck(own: PlanCheck): void {
  check = own;
}

export const checkPlans: PlanCheck = (talk, plans) => check(talk, plans);

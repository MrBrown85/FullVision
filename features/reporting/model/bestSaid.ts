// Whether the teacher's own words already call a piece of work the best, so Generate names no other. Only the plain ways
// to say so are known ("was his strongest assessment yet", "her best piece was the essay"). Anything looser is not guessed at.
import type { Facts } from '../../../data-api/commentEngine.ts';
import type { Desk } from './desk.ts';
import type { Row } from './rows.ts';
import { isTheirs } from './rows.ts';

const PIECE = '(?:piece|assessment|assignment|mark|score|result)';
const escaped = (text: string): string => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function callsOneBest({ first, name }: Facts): (row: Row) => boolean {
  const names = [first, name].filter(Boolean).map(each => `${escaped(each)}['’]s?`);
  const best = `(?:${['his', 'her', 'their', ...names].join('|')}) (?:own |very )?(?:best|strongest|highest|top)`;
  const isBest = `\\b(?:is|was|are|were|remains) (?:still |also |easily |clearly |by far )?${best} (?:${PIECE}s?|work)\\b`;
  const bestIs = `\\b${best} ${PIECE} (?:of work )?(?:so far |yet |this year |this term )?(?:is|was)\\b(?! (?:for|in)\\b)`;
  const says = new RegExp(`${isBest}|${bestIs}|\\bscored highest on (?:his|her|their)\\b`, 'i');
  return ({ text }) => says.test(text.replace(/\s+/g, ' '));
}

/** Whether a sentence Generate keeps calls a piece of work the best. */
export const isBestSaid = ({ rows, facts }: Desk): boolean => rows.filter(isTheirs).some(callsOneBest(facts));

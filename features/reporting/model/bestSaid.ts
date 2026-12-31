// Whether the teacher's own words already call a piece of work the best, so Generate names no other. Only plain ways to
// say so are known. "Her best work" is a piece only where the sentence says which: "her best work is done in groups" isn't.
import type { Facts } from '../../../data-api/commentEngine.ts';
import type { Desk } from './desk.ts';
import type { Row } from './rows.ts';
import { isTheirs } from './rows.ts';

const either = (words: readonly string[]): string => `(?:${words.join('|')})`;
const escaped = (text: string): string => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const TOP = '(?:very )?(?:best|strongest|highest|top)';
const PIECE = '(?:piece|assessment|assignment|mark|score|result)';
/** What a teacher calls a piece of work by. */
const KIND =
  '(?:essay|paragraph|story|poem|lab|report|quiz|test|exam|check|poster|project|presentation|assignment|assessment|piece|investigation|journal|infographic|proposal|study|model|video|speech|debate)';
const IS = '(?:is|was|are|were|remains)';
const HOW = '(?:still |also |easily |clearly |by far )?';
const SO_FAR = '(?:so far|yet|to date|this (?:year|term|semester))';
const DONE = '(?:done|made|written|produced|completed|created|handed in)';
/** Not "her best work habit". */
const ENDS = `(?=[.,;:!?)]|$| (?:${SO_FAR}|of|in|and|because|with)\\b)`;
const NOT_A_PIECE = '(?! (?:habit|ethic|skill|area)s?\\b)';
const WORD = '(?!(?:on|in|for|of|during|with|to)\\b)[^\\s.,;:!?]+ ';

function callsOneBest({ first, name, work }: Facts): (row: Row) => boolean {
  const names = [first, name].filter(Boolean).map(escaped);
  const whose = either(['his', 'her', 'their', ...names.map(each => `${each}['’]s?`)]);
  const who = either(['he', 'she', 'they', ...names]);
  const its = either(['the', 'this', whose]);
  const best = `${whose} (?:own )?${TOP}`;
  const everDone = `the ${TOP} (?:${PIECE}|work) (?:of work )?(?:that )?${who}(?: has| have|['’]s|['’]ve) (?:ever )?${DONE}`;
  const titles = work.map(({ title }) => title.trim()).filter(Boolean);
  const titled = either(['(?!)', ...titles.map(escaped)]);
  const kind = `(?:^|[,;:] )(?:${its}|an?) (?:${WORD}){0,4}${KIND}(?: (?:on|about|from) (?:[^\\s.,;:!?]+ ?){1,6}?)?`;
  const oneNamed = `(?:${its} (?!(?:result|product)s? of\\b)|an? (?:${WORD}){0,3}${KIND}\\b|["“]|${titled})`;
  const says = [
    `\\b${IS} ${HOW}${best} (?:${PIECE}s?\\b${NOT_A_PIECE}|work\\b${ENDS})`,
    `\\b${best} ${PIECE} (?:of work )?(?:${SO_FAR} )?(?:is|was)\\b(?! (?:for|in)\\b)`,
    `\\b${best} work (?:${SO_FAR} )?(?:is|was) ${oneNamed}`,
    `(?:${kind}|${titled}["”]?) ${IS} ${HOW}${best} ${SO_FAR}`,
    `\\b${IS} ${HOW}${everDone}\\b`,
    `\\b${everDone} (?:${SO_FAR} )?(?:is|was) ${oneNamed}`,
    '\\bscored highest on (?:his|her|their)\\b',
  ];
  const pattern = new RegExp(says.join('|'), 'i');
  return ({ text }) => pattern.test(text.replace(/\s+/g, ' '));
}

/** Whether a sentence Generate keeps calls a piece of work the best. */
export const isBestSaid = ({ rows, facts }: Desk): boolean => rows.filter(isTheirs).some(callsOneBest(facts));

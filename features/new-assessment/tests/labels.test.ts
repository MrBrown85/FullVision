import { expect, it } from 'vitest';
import { LABELS } from '../model/labels.ts';

const SMALL = new Set(['by', 'the', 'on', 'a', 'to', 'of', 'in', 'as', 'and', 'or']);
const SENTENCES = new Set([
  'titleExample',
  'studentsRead',
  'aboutFiles',
  'readingFile',
  'readingFiles',
  'stillReading',
  'pasteAddress',
  'noAddress',
  'notWeb',
  'longAddress',
  'noCategories',
  'kindExample',
  'dueEarly',
  'noStudents',
  'howTogether',
  'startPairs',
  'startGroups',
  'findExample',
  'noMatch',
  'fromRubric',
  'countsTowardNone',
  'closeEarly',
  'photoEach',
  'lowerFactor',
  'raiseFactor',
  'thisAssessment',
  'eachScored',
  'aboutDibels',
  'asLast',
  'noRubrics',
  'fromNothing',
  'anyClass',
  'noClasses',
  'lastUsed',
  'suggested',
  'notUsed',
  'notUsedYet',
  'pickKeys',
  'findRubric',
  'noMatchRubric',
  'needsName',
  'nameCriterion',
  'lookFor',
  'addComment',
  'giveComment',
  'aboutEach',
  'howScored',
  'aboutWording',
  'aboutOwn',
  'notFound',
  'notWhole',
  'notAllowed',
  'startsAgain',
  'draftTip',
]);

it('writes names and buttons in Title Case, and hints as sentences', () => {
  for (const [name, words] of Object.entries(LABELS)) {
    const isTitleCase = words.split(' ').every(word => SMALL.has(word) || !/^[a-z]/.test(word));
    expect(isTitleCase, name).toBe(!SENTENCES.has(name));
  }
});

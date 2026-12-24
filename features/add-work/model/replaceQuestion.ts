// The question asked once, on pressing Add Work, when photos a student handed in are about to be deleted (Colin approved
// the words, Dec 23 2026: any change needs his yes again).

/** One student whose own photos would go. */
export interface Replaced {
  readonly shortName: string;
  readonly ownPhotos: number;
  /** Pages the teacher added before, which go too. */
  readonly addedBefore: number;
  readonly newPages: number;
}

export interface ReplaceQuestion {
  readonly title: string;
  readonly message: string;
  readonly yes: string;
}

const LOST = ' Deleted photos can’t come back.';
const YES = 'Replace Photos';

/** "Mia, Sam and Jordan". Past three: "Mia, Sam, Jordan and 4 more". */
function namesOf(names: readonly string[]): string {
  const shown = names.slice(0, 3);
  const rest = names.length - shown.length;
  if (rest) return `${shown.join(', ')} and ${rest} more`;
  return [shown.slice(0, -1).join(', '), ...shown.slice(-1)].filter(Boolean).join(' and ');
}

function forOne({ shortName, ownPhotos, addedBefore, newPages }: Replaced): ReplaceQuestion {
  const isOne = ownPhotos === 1;
  const photos = isOne ? `The photo ${shortName} handed in` : `The ${ownPhotos} photos ${shortName} handed in`;
  const own = newPages === 1 ? 'the page you added' : 'the pages you added';
  const what = addedBefore
    ? `${photos} and the pages you added before will be deleted, and the new pages will take their place.`
    : `${photos} will be deleted, and ${own} will take ${isOne ? 'its' : 'their'} place.`;
  return { title: `Replace ${shortName}’s Photos?`, message: what + LOST, yes: YES };
}

/** Null when no student's own photos are being replaced. */
export function replaceQuestion(replaced: readonly Replaced[]): ReplaceQuestion | null {
  const theirs = replaced.filter(({ ownPhotos }) => ownPhotos > 0);
  const [only] = theirs;
  if (!only) return null;
  if (theirs.length === 1) return forOne(only);
  const names = namesOf(theirs.map(({ shortName }) => shortName));
  const message = theirs.some(({ addedBefore }) => addedBefore > 0)
    ? `The photos ${names} handed in, and any pages you added before, will be deleted, and the new pages will take their place.`
    : `The photos ${names} handed in will be deleted, and the pages you added will take their place.`;
  return { title: `Replace Photos for ${theirs.length} Students?`, message: message + LOST, yes: YES };
}

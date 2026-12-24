import { useEffect, useEffectEvent, useState } from 'react';
import type { WorkPlace, SameWork } from '../../../data-api/sameAssessment.ts';
import { readOtherClass } from '../../../data-api/sameAssessment.ts';
import type { Pile } from '../model/pile.ts';
import type { Adding } from '../model/run.ts';
import { secondClassOff, secondClassOn } from '../model/twoClasses.ts';
import { noticed } from '../model/where.ts';
import type { Change } from './useNews.ts';

/** The page's class, and a second one while the teacher says the pile has both. It is never on by itself. */
export function useTwoClasses(first: WorkPlace, adding: Adding, setAdding: Change) {
  const [second, setSecond] = useState<WorkPlace | null>(null);
  /** The class being read. */
  const [wanted, setWanted] = useState<SameWork | null>(null);
  const [said, setSaid] = useState('');
  const places = second ? [first, second] : [first];

  const matchAgain = (now: readonly WorkPlace[], again: (pile: Pile) => ReturnType<typeof secondClassOn>) => {
    setSaid(again(adding.pile).said);
    setAdding(was => ({ ...was, pile: noticed(now, again(was.pile).pile) }));
  };
  const land = useEffectEvent((other: SameWork, came: Awaited<ReturnType<typeof readOtherClass>>) => {
    setWanted(null);
    if (came === 'failed')
      return setSaid(`${other.className} can’t be read right now. Check the connection and try again.`);
    if (came === 'saving') return setSaid(`${other.className} is still saving. Try again in a moment.`);
    const own: WorkPlace = { classId: other.classId, assessmentId: other.assessmentId };
    setSecond(own);
    matchAgain([first, own], pile => secondClassOn([first, own], pile));
  });
  useEffect(() => {
    if (!wanted) return;
    let isLeft = false;
    readOtherClass(wanted)
      .then(came => (isLeft ? undefined : land(wanted, came)))
      .catch(reportError);
    return () => {
      isLeft = true;
    };
  }, [wanted]);
  return {
    places,
    /** The other class's name, while it is being read. */
    reading: wanted?.className ?? '',
    said: wanted ? `Reading ${wanted.className}…` : said,
    turnOn: (other: SameWork) => {
      setSaid('');
      setWanted(other);
    },
    turnOff: () => {
      setSecond(null);
      matchAgain([first], pile => secondClassOff(places, pile));
    },
  };
}

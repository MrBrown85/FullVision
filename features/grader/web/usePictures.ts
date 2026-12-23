import { useEffect, useState } from 'react';
import type { GraderShown } from '../model/grader.ts';
import type { GraderPlace } from '../model/queue.ts';
import { nearPages } from '../model/studentWork.ts';
import type { Pictures } from './pictures.ts';
import { makePictures } from './pictures.ts';

/** How long the pages on screen have to themselves. */
const FIRST = 2500;

/** The pictures, for as long as the Grader is open. The students on each side are fetched once this one's are here. */
export function usePictures(place: GraderPlace, { cell, work }: GraderShown): Pictures {
  const [pictures] = useState(() => makePictures());
  useEffect(() => () => pictures.shut(), [pictures]);
  useEffect(() => {
    const own = work?.pages ?? [];
    let isAsked = false;
    const askNear = () => {
      if (isAsked) return;
      isAsked = true;
      for (const near of nearPages(place)) pictures.ask(near.cell, near.id, 'page');
    };
    const look = () => {
      if (own.every(({ id }) => pictures.read(cell, id, 'page').state !== 'opening')) askNear();
    };
    const timer = setTimeout(askNear, FIRST);
    const stop = pictures.onChange(look);
    look();
    return () => {
      clearTimeout(timer);
      stop();
    };
  }, [pictures, place, cell, work]);
  return pictures;
}

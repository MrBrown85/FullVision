import { useEffect, useState } from 'react';
import type { GraderShown } from '../model/grader.ts';
import type { GraderPlace } from '../model/queue.ts';
import { nearPages } from '../model/studentWork.ts';
import type { Pictures } from './pictures.ts';
import { makePictures } from './pictures.ts';

/** The pictures, for as long as the Grader is open. The students on each side are fetched once this one's are here. */
export function usePictures(place: GraderPlace, { workCell, work }: GraderShown): Pictures {
  const [pictures] = useState(() => makePictures());
  useEffect(() => () => pictures.shut(), [pictures]);
  useEffect(() => {
    const own = work?.pages ?? [];
    const look = () => {
      if (own.some(({ id }) => pictures.read(workCell, id, 'page').state === 'opening')) return;
      stop();
      for (const near of nearPages(place)) pictures.ask(near.cell, near.id, 'page');
    };
    const stop = pictures.onChange(look);
    look();
    return stop;
  }, [pictures, place, workCell, work]);
  return pictures;
}

import { useEffect, useEffectEvent, useState } from 'react';
import type { WorkPlace } from '../../../data-api/sameAssessment.ts';
import type { StickerCode, StickerFound } from '../../../data-api/stickers.ts';
import { readStickerCodes, readStickers } from '../../../data-api/stickers.ts';
import type { WorkPage } from '../../../data-api/workPages.ts';
import type { Stickers } from '../model/pieces.ts';
import { NO_STICKERS } from '../model/pieces.ts';
import type { Scan } from '../model/scan.ts';
import { runsOf } from '../model/scan.ts';
import type { Pages } from './useSplit.ts';

/** A page's sticker, and the picture it was read from: a turned page is read again. */
interface Seen {
  readonly page: WorkPage;
  readonly found: StickerFound | null;
}

/** Reads the scan's pages for stickers while the teacher works, when its class has any. Leaving the scan stops it. */
export function useStickers(places: readonly WorkPlace[], scan: Scan, pages: Pages, mayRead: boolean): Stickers {
  const [codes, setCodes] = useState<readonly StickerCode[]>([]);
  const [seen, setSeen] = useState<ReadonlyMap<number, Seen>>(new Map());
  const ask = useEffectEvent(() => readStickerCodes(places.map(({ classId }) => classId)));
  useEffect(() => {
    let isLeft = false;
    ask()
      .then(found => (isLeft ? undefined : setCodes(found)))
      .catch(reportError);
    return () => {
      isLeft = true;
    };
  }, []);

  // Piece by piece from the top, so names come steadily.
  const wanted = runsOf(scan).flatMap(({ kept }) => kept.flatMap(at => scan.sheets[at]?.no ?? []));
  const read = useEffectEvent((signal: AbortSignal) => {
    const unread = wanted.flatMap(id => {
      const page = pages.get(id);
      return page && seen.get(id)?.page !== page ? { id, page } : [];
    });
    return readStickers(unread, signal, (id, found) => {
      const page = pages.get(id);
      if (page) setSeen(was => new Map(was).set(id, { page, found }));
    });
  });
  const every = [...wanted].sort((a, b) => a - b).join(' ');
  const isOn = codes.length > 0 && mayRead;
  useEffect(() => {
    if (!isOn) return;
    const life = new AbortController();
    read(life.signal).catch(reportError);
    return () => life.abort();
  }, [isOn, every, pages]);

  const found = [...seen].flatMap(([no, each]) => (pages.get(no) === each.page ? [[no, each.found] as const] : []));
  return codes.length ? { codes, found: new Map(found) } : NO_STICKERS;
}

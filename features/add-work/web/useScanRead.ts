import { useEffect, useState } from 'react';
import type { ScanRead } from '../../../data-api/workPages.ts';
import { readScan } from '../../../data-api/workPages.ts';

/** How far the reading of the PDF is. */
interface Reading {
  readonly step: 'read' | 'blank';
  readonly page: number;
  readonly pages: number;
}

/** A scan read page by page on this computer. Leaving it ends the reading. */
export function useScanRead(file: File): { readonly reading: Reading; readonly read: ScanRead | null } {
  const [reading, setReading] = useState<Reading>({ step: 'read', page: 0, pages: 0 });
  const [read, setRead] = useState<ScanRead | null>(null);
  useEffect(() => {
    const life = new AbortController();
    readScan(file, life.signal, (step, page, pages) => {
      if (!life.signal.aborted) setReading({ step, page, pages });
    })
      .then(made => (life.signal.aborted ? undefined : setRead(made)))
      .catch(reportError);
    return () => life.abort();
  }, [file]);
  return { reading, read };
}

/* Add Work's pages the server refused after the screen had said they were on their way. An app that shows them on the
   student's row keeps them on this device: it sets `keep` as it starts (data-api/keptWork.ts). Where none is set they are
   let go, and the sync dot says so (_workRefusedAfterSent, shared/data-student-work.ts). */
export type WorkAnswer = { result?: string; room?: number } | null | undefined;

export const keptWork: {
  /** Marks the upload `key` as kept. False when it is to go as before. */
  keep: ((key: string, answer: WorkAnswer) => boolean) | null;
} = { keep: null };

export const keepWork = (key: string, answer: WorkAnswer): boolean => !!keptWork.keep && keptWork.keep(key, answer);

// What shared/photo-queue.ts sets for other files to use through its bridge, as the type check sees it. Deleted with
// the bridge (docs/plans/es-modules-plan.md, "The Bridge", rule 3). Written from the module's returned object, which
// `window.PhotoQueue = PhotoQueue` at the end of that file checks against it. (`typeof import(...).PhotoQueue` is
// circular: the module reads window.PhotoQueue itself.)
declare var PhotoQueue: Window['PhotoQueue'];
interface PqWipeOpts {
  keep?: (owner: string) => boolean;
}
interface PhotoQueueApi {
  configure(opts?: PqConfig): void;
  ready(): Promise<PqMeta[]>;
  add(ref: PqRef, pageList: PqShrunk[]): Promise<PqAddReply>;
  addHandout(ref: PqRef, pageList: PqShrunk[]): Promise<PqAddReply>;
  placeHandout(map: Record<string, string>): Promise<PqPlaceReply>;
  handoutPathOk(path: unknown, course: unknown, resource: unknown): boolean;
  addBulletin(ref: PqRef, pageList: PqShrunk[]): Promise<PqAddReply>;
  placeBulletin(map: Record<string, string>): Promise<PqPlaceReply>;
  bulletinPathOk(path: unknown, course: unknown): boolean;
  rekey(a: string | Record<string, string> | null, b?: string | null): Promise<PqPlaceReply>;
  send(opts?: PqSendOpts): Promise<PqOut>;
  stats(): PqStats;
  pages(submission?: string): PqPage[];
  blobs(id: string): Promise<PqBlobs | null>;
  retry(id: string, opts?: { again?: boolean }): Promise<{ ok: boolean; reason?: string }>;
  remove(id: string | null): Promise<{ ok: boolean; reason?: string }>;
  wipe(opts?: PqWipeOpts): Promise<{ ok: boolean; error: string | null }>;
  owners(): Promise<(string | null)[]>;
  forget(owner: string | null): Promise<void>;
  release(): void;
  subscribe(listener: (event: PqEvent) => void): () => void;
  pathFor(ids: PqIds): string;
  thumbPathFor(ids: PqIds): string;
  isServerId(id: unknown): boolean;
  isLocalId(id: unknown): boolean;
  newLocalId(): string;
  indexedDbStore(name?: string): PqStore;
  applyPatch(meta: PqMeta, patch: PqPatch): PqMeta;
  BACKOFF_MS: number[];
  SLOW_AFTER: number;
}
interface Window {
  PhotoQueue: PhotoQueueApi;
}

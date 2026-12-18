// What s/take-sync.ts, s/take-sync-queue.ts, s/take-sync-device.ts and s/take-sync-demo.ts set for other files to use,
// as the type check sees it. TakeSyncLive (s/take-sync-live.ts, the database slice) is a TakeSyncHalf.
interface TakeSyncTake {
  id: string;
  aid: string;
  mime: string;
  student: string;
  startedAt: number;
  // this device's id (TakeSync.deviceId): random, made once, kept on the device
  device?: string;
  // a take carried over from an earlier visit (TakeSync.carry)
  carried?: boolean;
}
interface TakeSyncUnfinished {
  takeId: string;
  pieces: number;
  ms: number;
  mime: string;
  lastAt: string;
  elsewhere: boolean;
}
interface TakeSyncStatus {
  queued: number;
  sent: number;
  refused: { seq: number; code: string }[];
  started: boolean;
  waiting: boolean;
}
interface TakeSyncApi {
  as(studentId: string): void;
  begin(aid: string, opt?: { mime?: string }): TakeSyncTake;
  push(take: TakeSyncTake, seq: number, blob: Blob, ms?: number): void;
  flush(take: TakeSyncTake): Promise<number>;
  closing(take: TakeSyncTake): void;
  kept(take: TakeSyncTake): void;
  dropped(take: TakeSyncTake): void;
  unfinished(aid: string): Promise<TakeSyncUnfinished | null>;
  recover(aid: string): Promise<{ blob: Blob; mime: string; ms: number } | null>;
  carry(): Promise<{ queued: number; wiped: number }>;
  status(take: TakeSyncTake): TakeSyncStatus;
  signedOut(): void;
  kick(): void;
  useDemo(on: boolean | null): void;
  lose(): Promise<unknown[]>;
  device: ReturnType<typeof import('../../../s/take-sync-device.ts').TakeSyncDevice.make>;
  deviceId: string;
  limits: {
    intervalMs: number;
    pieceMaxBytes: number;
    maxPieces: number;
    elsewhereMs: number;
    keepUnsentMs: number;
    linkBatch: number;
    linkLifeMs: number;
  };
}
// What a half does for the queue; every call may reject with an Error whose message is the code.
interface TakeSyncHalf {
  start(take: TakeSyncTake): Promise<{ takeId: string }>;
  links(
    take: TakeSyncTake,
    from: number,
    count: number,
  ): Promise<{ links: string[]; landed: { seq: number; bytes: number }[]; expiresAt: string }>;
  put(
    take: TakeSyncTake,
    seq: number,
    link: string,
    blob: Blob,
    ms: number,
    opts?: { keepalive?: boolean },
  ): Promise<void>;
  drop(take: TakeSyncTake): Promise<void>;
  list(aid: string, student: string, device?: string): Promise<TakeSyncUnfinished | null>;
  read(aid: string, student: string, device?: string): Promise<{ mime: string; ms: number; pieces: Blob[] } | null>;
}
interface Window {
  TakeSync: TakeSyncApi;
  TakeSyncMake(opts?: {
    store?: import('../../../s/take-sync-device.ts').DeviceStore;
    student?: string;
    demo?: boolean | null;
    deviceId?: string;
  }): TakeSyncApi;
}

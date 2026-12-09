// What shared/data-quiz-pictures.js sets for other files to use, as the type check sees it.
interface Window {
  QuizPictures?: {
    hold(blob: Blob, mime: string): string;
    description(cid: string, pid: string): string | null;
    describe(cid: string, pid: string, text: string): void;
    url(cid: string, pid: string, aid?: string): Promise<string | null>;
    open(cid: string, pid: string, aid?: string): Promise<Blob | null>;
    read(cid: string, aid: string): Promise<boolean>;
    saved<T>(cid: string, aid: string, payload: any, result: T): T;
    upload(sb: any, path: string, blob: Blob): Promise<{ error: any }> | null;
    isBatch(batch: any): boolean;
    commit(batch: any): Promise<{ error: any }>;
    copied(srcCid: string, srcAid: string, payload: any): any;
    forget(cid: string, aid?: string): void;
    sample(cid: string, aid: string, pid: string, address: string, words: string): void;
    resume(): void;
    drain(): Promise<number>;
    unkept(): number;
    named(payload: any): string[];
    DESCRIPTION_MAX: number;
    AGAIN_MS: number[];
    WAIT: { ms: number };
    BUCKET: string;
  };
  QuizPictureShrink?: any;
}

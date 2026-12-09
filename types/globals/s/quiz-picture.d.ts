// What s/quiz-picture.js sets for other files to use, as the type check sees it.
interface Window {
  StudentQuizPicture: {
    ICONS: { zoom: string; close: string; picture: string };
    NONE: string;
    failed: Record<string, number>;
    from(raw: any): string | null;
    setSource(
      fn: ((pid: string, aid: string, cid: string) => Promise<{ url: string; description: string } | null>) | null,
    ): void;
    figure(
      pid: string | null,
      opts?: { aid?: string; cid?: string; alt?: string; zoom?: boolean; small?: boolean },
    ): string;
    thumb(pid: string | null, opts?: { aid?: string; cid?: string }): string;
    under(html: string, pid: string | null, opts?: { aid?: string; cid?: string }): string;
    ask(pid: string, aid: string, cid: string): void;
    ready(quiz: any, aid: string): Promise<boolean>;
    waiting(quiz: any): boolean;
    fill(pid: string): void;
    close(): void;
    known: Record<string, { url: string; description: string } | null>;
    SAMPLE: { id: string; url: string; description: string };
    demo(body: any): any;
    fromRoute(res: any): Promise<{ url: string; description: string } | null>;
  };
}
declare var StudentQuizPicture: Window['StudentQuizPicture'];

// What shared/add-work-files.js sets for other files to use, as the type check sees it.
// shared/add-work-files.js, and what it and teacher/add-work-class.js call
// from files outside this check. Only the members they use are typed.
declare var AddWorkFiles: {
  prepare(
    files: unknown[],
    opts?: { word?: boolean },
  ): Promise<{ pages: any[]; said: string; writing: any; original: any }>;
  hand(
    cid: string,
    sid: string,
    aid: string,
    got: { pages: any[]; writing: any; original?: any },
  ): Promise<{ result?: string; said?: string }>;
  refusal(res: unknown): string;
  answer(res: { result?: string }): string;
};
interface Window {
  AddWorkFiles?: typeof AddWorkFiles;
}

// What teacher/help-video.js sets for other files to use, as the type check sees it.
interface Window {
  HelpVideo: { open(article: { title: string; video: string }, trigger: HTMLElement | null): void };
}
declare var HelpVideo: Window['HelpVideo'];

// What teacher/top-bar.js sets for other files to use, as the type check sees it.
interface Window {
  // The top bar (teacher/top-bar.js): drawn once, then only its lit tab changes.
  TopBar: { draw(activePage: string): void; barKey(html: string): string };
}

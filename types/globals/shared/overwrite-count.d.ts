// What shared/overwrite-count.js sets for other files to use, as the type check sees it.
interface Window {
  // shared/overwrite-count.js: lets a test (standing for a reload) detach it.
  OverwriteCount?: { detach(): void };
}

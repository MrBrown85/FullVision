// What shared/word-writing.js sets for other files to use, as the type check sees it.
interface Window {
  // A Word file becomes writing (docs/plans/word-files-plan.md): shared/word-writing.js, s/send-word.js, s/send-word-view.js.
  WordWriting: any;
}

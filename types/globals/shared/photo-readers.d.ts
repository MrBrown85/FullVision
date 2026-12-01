// What shared/photo-readers.js sets for other files to use, as the type check sees it.
declare var PhotoReaders: { openPdf: unknown };
interface Window {
  PhotoReaders?: typeof PhotoReaders;
}

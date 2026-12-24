/** The browser's own print. The page takes the paper's name while it prints: Save as PDF names the file from it. */
export function printPage(fileName: string): void {
  const title = document.title;
  document.title = fileName;
  const done = () => {
    document.title = title;
  };
  window.addEventListener('afterprint', done, { once: true });
  window.print();
}

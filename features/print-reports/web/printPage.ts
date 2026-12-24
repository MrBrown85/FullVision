/** The browser's own print. The page takes the file's name while it prints: Save as PDF names the file from it. Over once
 * the print box has closed, however it closed. */
export const printPage = (fileName: string): Promise<void> =>
  new Promise(resolve => {
    const { title } = document;
    document.title = fileName;
    const done = () => {
      document.title = title;
      resolve();
    };
    window.addEventListener('afterprint', done, { once: true });
    window.print();
  });

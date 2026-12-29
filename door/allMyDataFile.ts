// Makes Download All My Data's file from the new layer. Its code comes the first time a teacher asks for the file.
import type { ExportPage } from '../shared/all-my-data-sheets.ts';

export async function makeFile(page: ExportPage): Promise<void> {
  const [{ makeExport }, { rowSource }] = await Promise.all([
    import('../shared/all-my-data-sheets.ts'),
    import('./allMyDataRows.ts'),
  ]);
  await makeExport(page, rowSource);
}

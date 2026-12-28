// Makes Download All My Data's file from today's data layer. The new one has its own (door/allMyDataFile.ts).
import './layer.ts';
import type { ExportPage } from '../shared/all-my-data-sheets.ts';

/** Its code comes the first time a teacher asks for the file. */
export async function makeFile(page: ExportPage): Promise<void> {
  const { AllMyData } = await import('../shared/all-my-data.ts');
  await AllMyData.run(page);
}

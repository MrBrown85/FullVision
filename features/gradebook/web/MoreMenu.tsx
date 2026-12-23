import type { ClassId } from '../../../data-api/ids.ts';
import { ActionMenu } from '../../../ui/ActionMenu.tsx';
import type { ExportFile } from '../model/exportFile.ts';
import { exportFile } from '../model/exportFile.ts';

function save({ name, text }: ExportFile): void {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([text], { type: 'text/csv' }));
  link.download = name;
  link.click();
  URL.revokeObjectURL(link.href);
}

/** ⋯, for what is rarely wanted. */
export function MoreMenu({ classId }: { readonly classId: ClassId }) {
  return (
    <ActionMenu label="More" actions={[{ name: 'Export', onChoose: () => save(exportFile(classId)) }]}>
      ⋯
    </ActionMenu>
  );
}

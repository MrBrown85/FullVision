import type { ClassId } from '../../../data-api/ids.ts';
import { ActionMenu } from '../../../ui/ActionMenu.tsx';
import { Icon } from '../../../ui/Icon.tsx';
import { exportFile } from '../model/exportFile.ts';
import { LABELS } from '../model/labels.ts';

function saveExport(classId: ClassId): void {
  const { name, text } = exportFile(classId);
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([text], { type: 'text/csv' }));
  link.download = name;
  link.click();
  URL.revokeObjectURL(link.href);
}

/** ⋯, for what is rarely wanted. */
export function MoreMenu({ classId, onPrint }: { readonly classId: ClassId; readonly onPrint: () => void }) {
  return (
    <ActionMenu
      label={LABELS.more}
      actions={[
        { name: 'Print Grades', onChoose: onPrint },
        { name: LABELS.export, onChoose: () => saveExport(classId) },
      ]}
    >
      <Icon name="more" />
    </ActionMenu>
  );
}

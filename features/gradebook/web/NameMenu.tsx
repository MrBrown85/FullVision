import type { StudentId } from '../../../data-api/ids.ts';
import { PointMenu } from '../../../ui/PointMenu.tsx';
import type { useNameMenu } from './useNameMenu.ts';

const ICONS = {
  page: 'student',
  only: 'onlyOne',
  observe: 'observe',
  copy: 'copy',
  missing: 'missing',
  excuse: 'excused',
  clear: 'clear',
  undo: 'undo',
} as const;

/** The menu open on a student's name. */
export function NameMenu(props: {
  readonly menu: ReturnType<typeof useNameMenu>;
  readonly studentPage: (studentId: StudentId) => string;
}) {
  const { opened, choose, close } = props.menu;
  if (!opened) return null;
  const { student } = opened;
  const groups = opened.lines.map(group =>
    group.map(({ id, name, count, off, list }) => ({
      id,
      name,
      icon: ICONS[id],
      off: off || undefined,
      href: id === 'page' ? props.studentPage(student.id) : undefined,
      ...(count !== null && { count }),
      ...(list.length > 0 && { lines: list }),
    })),
  );
  return (
    <PointMenu<string>
      label={student.name}
      at={opened.at}
      groups={groups}
      isByKey={opened.isByKey}
      onChoose={choose}
      onClose={close}
    />
  );
}

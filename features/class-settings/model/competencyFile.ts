// Competencies as a CSV: Code, Title, Curricular Competency, I Can Statements and Folder, out and in.
import type { BackupFile } from '../../../data-api/backup.ts';
import type { ClassMap } from '../../../data-api/classMap.ts';
import type { NewCompetency } from '../../../data-api/mapChanges.ts';
import { rowsIn } from './listCells.ts';

const HEAD = ['Code', 'Title', 'Curricular Competency', 'I Can Statements', 'Folder'];
const cell = (text: string): string => `"${text.replaceAll('"', '""')}"`;

/** The mark at its start tells Excel how accents are kept. */
export function competencyFile(className: string, map: ClassMap): BackupFile {
  const { competencies, folders } = map;
  const rows = competencies.map(({ code, name, words, iCan, folder }) => [
    code,
    name,
    words,
    iCan.join('\n'),
    folders.find(({ id }) => id === folder)?.name ?? '',
  ]);
  return {
    name: `${(className || 'class').replaceAll(/[^\w-]+/g, '_')}_competencies.csv`,
    text: `\uFEFF${[HEAD, ...rows].map(row => row.map(cell).join(',')).join('\n')}`,
  };
}

/** The columns by their headings, or in the export's order in a file without them. Rows with neither a title nor wording
    are left out. */
export function competenciesIn(text: string): readonly NewCompetency[] {
  const rows = rowsIn(text);
  const heads = (rows[0]?.cells ?? []).map(head => head.toLowerCase());
  const at = (test: (head: string) => boolean): number => heads.findIndex(test);
  const [title, words] = [
    at(head => head === 'title' || head === 'name'),
    at(head => head.includes('competency') || head === 'wording'),
  ];
  const hasHeads = title >= 0 || words >= 0;
  const places = hasHeads
    ? [
        at(head => head === 'code'),
        title,
        words,
        at(head => head.includes('i can')),
        at(head => head === 'folder' || head === 'group'),
      ]
    : [0, 1, 2, 3, 4];
  return rows.slice(hasHeads ? 1 : 0).flatMap(({ cells }): readonly NewCompetency[] => {
    const [code = '', name = '', wording = '', iCan = '', folder = ''] = places.map(place => cells[place] ?? '');
    if (!name && !wording) return [];
    return [
      {
        code,
        name: name || wording.slice(0, 40),
        words: wording,
        source: '',
        iCan: iCan
          .split(/\r?\n/)
          .map(line => line.trim())
          .filter(Boolean),
        bankId: '',
        folder,
        makesFolder: true,
        course: null,
      },
    ];
  });
}

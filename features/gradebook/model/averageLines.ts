import type { Assessment } from '../../../data-api/assessments.ts';
import type { Column } from '../../../data-api/columns.ts';

/** A Class Average in a 48 px column: a level over its percent, and points over their total once they are longer than
    "7/10". '' reads as none. */
export function averageLines(text: string): readonly string[] {
  if (!text) return ['—'];
  if (text.includes(' · ')) return text.split(' · ');
  const cut = text.indexOf('/');
  return cut < 0 || text.length <= 4 ? [text] : [text.slice(0, cut), text.slice(cut)];
}

/** "Class Results for Density Lab, QAP1: 3.0": what the button on an average opens, then the average itself. */
export function averageSpoken({ title }: Pick<Assessment, 'title'>, row: Column | null, text: string): string {
  const name = row && row.takes !== 'piece' ? `, ${row.name}` : '';
  return `Class Results for ${title || 'this assessment'}${name}: ${text || 'no score'}`;
}

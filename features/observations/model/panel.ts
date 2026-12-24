// What the Filter panel lists, ready to show: the web page and the Mac app both ask this.
import { readTerms } from '../../../data-api/classes.ts';
import type { ClassId } from '../../../data-api/ids.ts';
import type { ObservationContext, ObservationType, TagGroup } from '../../../data-api/observations.ts';
import { readTags } from '../../../data-api/observations.ts';
import type { DateChoice } from './filters.ts';
import { DATES, titled } from './filters.ts';
import { CONTEXTS, TYPES } from './kinds.ts';
import { found } from './search.ts';

interface TypeLine {
  readonly id: ObservationType;
  readonly name: string;
  readonly colour: string;
}

interface ContextLine {
  readonly id: ObservationContext;
  readonly name: string;
}

interface DateLine {
  readonly id: DateChoice;
  readonly name: string;
}

export interface NoteLists {
  /** The tags with what was typed in them, under their headings. A heading with none goes. */
  readonly tags: readonly TagGroup[];
  readonly types: readonly TypeLine[];
  readonly contexts: readonly ContextLine[];
  /** This Term only in a class with terms. */
  readonly dates: readonly DateLine[];
}

const TITLED_CONTEXTS = CONTEXTS.map(({ id, name }) => ({ id, name: titled(name) }));

/** `typed`: what is in the panel's own search box, which looks in the tags alone. */
export function noteLists(classId: ClassId, typed: string, door = { readTags, readTerms }): NoteLists {
  const groups = door.readTags(classId).map(({ name, tags }) => ({
    name,
    lines: tags.map(tag => ({ seek: tag.name, tag })),
  }));
  return {
    tags: found(groups, typed).map(({ name, lines }) => ({
      name: titled(name ?? ''),
      tags: lines.map(({ tag }) => tag),
    })),
    types: TYPES,
    contexts: TITLED_CONTEXTS,
    dates: DATES.filter(({ id }) => id !== 'term' || door.readTerms(classId).length > 0),
  };
}

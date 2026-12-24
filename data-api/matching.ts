// What one class calls the same thing as another: competencies by their words, and categories, modules and rubrics by
// name.
import { fieldsOf, listOf, textOf } from './check.ts';
import type { ClassId, LinkedTagId } from './ids.ts';
import { toLinkedTagId } from './ids.ts';
import './layer.ts';
import { getSections } from '../shared/data-learning-map.ts';

export const plain = (name: string): string => name.toLowerCase().replaceAll(/\s+/g, ' ').trim();

interface Tag {
  readonly id: string;
  readonly label: string;
  readonly text: string;
  readonly section: string;
}

/** Every competency of a class, once for each section it is in. */
export function tagsOf(classId: ClassId): readonly Tag[] {
  return listOf(getSections(classId)).flatMap(row => {
    const section = fieldsOf(row);
    return listOf(section['tags']).map(each => {
      const tag = fieldsOf(each);
      return {
        id: textOf(tag['id']),
        label: textOf(tag['label']) || textOf(tag['text']) || textOf(tag['code']),
        text: textOf(tag['text']) || textOf(tag['i_can_text']),
        section: textOf(section['name']),
      };
    });
  });
}

export interface Matched {
  readonly ids: readonly LinkedTagId[];
  /** The names of those the other class doesn't have. */
  readonly dropped: readonly string[];
}

/** By its short name, then its whole wording. Of two the same, the one in the same section. */
export function matchTags(from: ClassId, to: ClassId, tagIds: readonly LinkedTagId[]): Matched {
  const [here, there] = [tagsOf(from), tagsOf(to)];
  const named = (words: string) =>
    plain(words) ? there.filter(tag => [tag.label, tag.text].map(plain).includes(plain(words))) : [];
  const found = tagIds.flatMap(id => {
    const tag = here.find(each => each.id === id);
    if (!tag) return [];
    const byLabel = named(tag.label);
    const same = byLabel.length ? byLabel : named(tag.text);
    const match = same.find(({ section }) => plain(section) === plain(tag.section)) ?? same[0];
    return { name: tag.label, id: match?.id };
  });
  return {
    ids: [...new Set(found.flatMap(({ id }) => id ?? []))].map(toLinkedTagId),
    dropped: found.flatMap(({ id, name }) => (id ? [] : name)),
  };
}

/** The one of these with this name. Null when there is none, or the name is ''. */
export const sameNamed = <T extends { readonly name: string }>(list: readonly T[], name: string): T | null =>
  (plain(name) && list.find(each => plain(each.name) === plain(name))) || null;

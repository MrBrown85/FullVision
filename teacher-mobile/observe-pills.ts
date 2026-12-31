// @ts-check
/* observe-pills.ts: an observation's type and tags, as its card and Sweep show them. */
import type { TagId } from '../data-api/ids.ts';
import type { ObservationType } from '../data-api/observations.ts';
import { toTag } from '../data-api/observations.ts';
import { typeName } from '../features/observations/model/kinds.ts';
import { MComponents as MC } from './components.ts';

/* Type, context and tags render as text; tags keep their colour dot. */
export function typePill(type: ObservationType | null) {
  if (!type) return '';
  return '<span class="m-obs-type-pill" data-sentiment="' + type + '">' + MC.esc(typeName(type)) + '</span>';
}
/* The card's type: a solid word block in a fixed width so names line
   up. An untyped note is an empty outline. */
export function typeBlock(type: ObservationType | null) {
  if (!type) return '<span class="m-obs-type m-obs-type-none" aria-hidden="true"></span>';
  return '<span class="m-obs-type" data-sentiment="' + type + '">' + MC.esc(typeName(type)) + '</span>';
}
export function tagChips(dims: readonly TagId[]) {
  return dims
    .map(function (dim) {
      var tag = toTag(dim);
      return (
        '<span class="m-obs-tag-chip"><span class="m-obs-tag-dot" style="background:' +
        tag.colour +
        '"></span>' +
        MC.esc(tag.name) +
        '</span>'
      );
    })
    .join('');
}

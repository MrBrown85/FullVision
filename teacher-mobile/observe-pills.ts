// @ts-check
/* observe-pills.ts: an observation's type and tags, as its card and Sweep show them. */
import type { TagId } from '../data-api/ids.ts';
import type { ObservationType } from '../data-api/observations.ts';
import { toTag } from '../data-api/observations.ts';
import { typeName } from '../features/observations/model/kinds.ts';
import { html } from '../shared/html.ts';

/* Type, context and tags render as text; tags keep their colour dot. */
export const typePill = (type: ObservationType | null): string =>
  type ? String(html`<span class="m-obs-type-pill" data-sentiment="${type}">${typeName(type)}</span>`) : '';

/* The card's type: a solid word block in a fixed width so names line
   up. An untyped note is an empty outline. */
export const typeBlock = (type: ObservationType | null): string =>
  String(
    type
      ? html`<span class="m-obs-type" data-sentiment="${type}">${typeName(type)}</span>`
      : html`<span class="m-obs-type m-obs-type-none" aria-hidden="true"></span>`,
  );

export const tagChips = (dims: readonly TagId[]): string =>
  dims
    .map(toTag)
    .map(({ colour, name }) =>
      String(
        html`<span class="m-obs-tag-chip"><span class="m-obs-tag-dot" style="background:${colour}"></span>${name}</span>`,
      ),
    )
    .join('');

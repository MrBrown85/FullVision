// How this teacher last printed rubrics.
import type { KeptPrinting } from './printable.ts';
import './layer.ts';
import { _safeLSSet, _safeParseLS } from '../shared/data-local-copies.ts';
import { fieldsOf, textOf } from './check.ts';

const KEPT = 'rubric-print-options';

export function readKeptRubricPrinting(): KeptPrinting {
  const { layout, nameStyle, include } = fieldsOf(_safeParseLS(KEPT, null));
  const parts = Object.entries(fieldsOf(include)).filter(([, isOn]) => typeof isOn === 'boolean');
  return {
    size: textOf(layout),
    name: nameStyle === 'first' ? 'first' : 'preferred',
    include: Object.fromEntries(parts.map(([part, isOn]) => [part, isOn === true])),
  };
}

export function keepRubricPrinting({ size, name, include }: KeptPrinting): void {
  _safeLSSet(KEPT, JSON.stringify({ layout: size, nameStyle: name, include }));
}

// How this teacher last printed rubrics.
import { keepHere, readJsonHere } from './device.ts';
import type { KeptPrinting } from './printable.ts';
import { fieldsOf, textOf } from './check.ts';

const KEPT = 'rubric-print-options';

export function readKeptRubricPrinting(): KeptPrinting {
  const { layout, nameStyle, include } = fieldsOf(readJsonHere(KEPT));
  const parts = Object.entries(fieldsOf(include)).filter(([, isOn]) => typeof isOn === 'boolean');
  return {
    size: textOf(layout),
    name: nameStyle === 'first' ? 'first' : 'preferred',
    include: Object.fromEntries(parts.map(([part, isOn]) => [part, isOn === true])),
  };
}

export function keepRubricPrinting({ size, name, include }: KeptPrinting): void {
  keepHere(KEPT, JSON.stringify({ layout: size, nameStyle: name, include }));
}

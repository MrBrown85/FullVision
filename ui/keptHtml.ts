// What a printed report is made of, and nothing else: words, tables, drawn shapes and the styles they wear. A kept copy
// is somebody's saved HTML, so what isn't named here is left out of it. Nothing named here can load anything, run, take
// anyone to another page, or be typed in.

const PARTS = new Set(
  `div span p br hr b strong i em u s small sub sup h1 h2 h3 h4 h5 h6 section article header footer ul ol li dl dt dd
  table caption colgroup col thead tbody tfoot tr th td style`.split(/\s+/),
);
const SHAPES = new Set('svg g path circle ellipse rect line polyline polygon text tspan title'.split(' '));

/** What only says something, whatever is in it. */
const WORDS = /^(class|id|role|title|lang|dir|xmlns|(aria|data)-[\w-]+)$/;
/** What places, sizes or colours, in values that pass `isPlain`. */
const LOOKS = new Set(
  `style colspan rowspan span scope start width height viewbox preserveaspectratio d x y x1 x2 y1 y2 cx cy r rx ry dx
  dy points transform fill fill-opacity fill-rule opacity stroke stroke-width stroke-opacity stroke-linecap
  stroke-linejoin stroke-dasharray stroke-dashoffset text-anchor dominant-baseline font-size font-weight font-family
  shape-rendering vector-effect`.split(/\s+/),
);

/** Every function a report's styles may use. `url()`, `image-set()` and the others that load something are not here. */
const FUNCTIONS = new Set(
  `var calc min max clamp rgb rgba hsl hsla color-mix light-dark repeat minmax fit-content linear-gradient rotate scale
  translate translatex translatey matrix where is not has nth-child nth-last-child nth-of-type nth-last-of-type`.split(
    /\s+/,
  ),
);

/** No other function, and no escape, which could spell one. */
const isPlain = (text: string): boolean =>
  !text.includes('\\') &&
  [...text.matchAll(/([^\s(){}[\],:;.+*/>~'"]*)\(/g)].every(
    ([, name = '']) => !name || FUNCTIONS.has(name.toLowerCase()),
  );

/** A copy's own styles bring in no others, and stay off what the copy stands in. */
const isOwnStyle = (text: string): boolean => isPlain(text) && !/@(?!media\b)|:host/i.test(text);

function isKept(at: Element): boolean {
  if (at.namespaceURI === 'http://www.w3.org/2000/svg') return SHAPES.has(at.localName);
  return PARTS.has(at.localName) && (at.localName !== 'style' || isOwnStyle(at.textContent));
}

const isKeptValue = (name: string, value: string): boolean =>
  WORDS.test(name) || (LOOKS.has(name.toLowerCase()) && isPlain(value));

/** Takes out of `made`, which is on no page yet, everything a printed report doesn't have. */
export function keepReport(made: ParentNode): void {
  for (const at of made.querySelectorAll('*'))
    if (isKept(at)) {
      for (const name of at.getAttributeNames())
        if (!isKeptValue(name, at.getAttribute(name) ?? '')) at.removeAttribute(name);
    } else at.remove();
}

/** What a part looks like, as a flat list of values, or null when it is scrolled away. Runs in the page. Places are from
    the grid's top left corner. A box, which holds other parts, is measured without what is in it. */
export function measure(part, { grid, isBox }) {
  const from = grid.getBoundingClientRect();
  const box = part.getBoundingClientRect();
  const middle = box.y + box.height / 2;
  if (middle > innerHeight) return null;
  if (part !== grid && grid.contains(part)) {
    if (middle < from.top || middle > from.bottom) return null;
    const names = grid.querySelector('[aria-pressed]').parentElement.parentElement.getBoundingClientRect();
    if (
      part.closest('td, [role=gridcell], .gb-grid-colheads, [role=columnheader]') &&
      box.x + box.width / 2 < names.right
    )
      return null;
  }
  const px = value => Math.round(value * 100) / 100;
  const place = (name, box) => ({
    [`${name}left`]: px(box.x - from.x),
    [`${name}top`]: px(box.y - from.y),
    [`${name}width`]: px(box.width),
    [`${name}height`]: px(box.height),
  });
  /** A colour in one form: a mixed one is written color(srgb 0 0.5 1 / 0.1). */
  const plain = colour => {
    const [red, green, blue, alpha = '1'] = colour.match(/[\d.]+/g);
    const shades = [red, green, blue].map(shade => Math.round(shade * (colour.startsWith('color') ? 255 : 1)));
    return alpha === '1' ? `rgb(${shades.join(', ')})` : `rgb(${shades.join(', ')}) at ${px(alpha * 100)}%`;
  };
  const clear = colour => /^rgba\(.*, 0\)$/.test(colour);
  const side = (style, name) => {
    const [width, line, colour] = ['Width', 'Style', 'Color'].map(end => style[`border${name}${end}`]);
    return width === '0px' || clear(colour) ? 'none' : `${width} ${line} ${plain(colour)}`;
  };
  const look = (name, style) => {
    const borders = ['Top', 'Right', 'Bottom', 'Left'].map(at => side(style, at));
    return {
      [`${name}background`]: clear(style.backgroundColor) ? 'none' : plain(style.backgroundColor),
      [`${name}border`]: new Set(borders).size === 1 ? borders[0] : borders.join(' / '),
      [`${name}corners`]: style.borderRadius,
      [`${name}shadow`]: style.boxShadow
        .replaceAll('rgba(0, 0, 0, 0) 0px 0px 0px 0px, ', '')
        .replace(/(color|rgba?)\([^)]+\)/g, plain),
      [`${name}padding`]: style.padding,
      [`${name}opacity`]: style.opacity,
    };
  };

  const own = getComputedStyle(part);
  const ring = own.outlineStyle === 'none' || clear(own.outlineColor);
  const out = {
    ...place('', box),
    ...look('', own),
    'focus ring': ring
      ? 'none'
      : `${own.outlineWidth} ${own.outlineStyle} ${plain(own.outlineColor)}, ${own.outlineOffset}`,
  };
  // The colour at a part's left end, which may be its own, what shows through it, or a layer laid over it.
  const layers = document.elementsFromPoint(box.x + 2, middle);
  const painted = layers.find(
    layer => !clear(getComputedStyle(layer).backgroundColor) && !(isBox && layer !== part && part.contains(layer)),
  );
  if (painted && painted !== part) {
    const isLaidOver = part.contains(painted) && Math.abs(painted.getBoundingClientRect().width - box.width) < 1;
    if (isLaidOver)
      Object.assign(out, look('', getComputedStyle(painted)), { padding: own.padding, opacity: own.opacity });
    else out.background = plain(getComputedStyle(painted).backgroundColor);
  }
  // A table's cells share their lines, so each may be half a line along, and names the lines on its other sides.
  if (part.matches('td, [role=gridcell]')) {
    out.border = [...new Set(out.border.split(' / '))].filter(line => line !== 'none').join(' / ') || 'none';
    if (own.borderCollapse === 'collapse') out.left = Math.floor(out.left);
  }
  for (const at of ['before', 'after']) {
    const drawn = getComputedStyle(part, `::${at}`);
    if (['none', 'normal'].includes(drawn.content)) continue;
    const { background, border } = look('', drawn);
    if (background !== 'none' || border !== 'none') Object.assign(out, look(`drawn ${at}: `, drawn));
  }

  if (isBox) return out;

  const field = part.matches('input, select') && part;
  out.words = (field ? field.selectedOptions?.[0].text || field.placeholder : part.innerText)
    .replace(/\s+/g, ' ')
    .trim();
  const walk = document.createTreeWalker(part, NodeFilter.SHOW_TEXT);
  let text = walk.nextNode();
  const isDrawn = node => node.data.trim() && node.parentElement.getClientRects().length;
  while (text && !isDrawn(text)) text = walk.nextNode();
  const holder = field || text?.parentElement;
  if (holder) {
    const type = getComputedStyle(holder);
    Object.assign(out, {
      'words colour': plain(type.color),
      font: type.fontFamily,
      'font size': type.fontSize,
      'font weight': type.fontWeight,
      'line height': type.lineHeight,
      'letter spacing': type.letterSpacing,
    });
  }
  if (text && !field) {
    const range = document.createRange();
    range.selectNodeContents(text);
    Object.assign(out, place('words ', range.getBoundingClientRect()));
    // The tile or badge the words sit on, when that is a smaller thing inside the part.
    let tile = holder;
    while (tile !== part && look('', getComputedStyle(tile)).background === 'none') tile = tile.parentElement;
    if (tile !== part)
      Object.assign(out, place('tile ', tile.getBoundingClientRect()), look('tile ', getComputedStyle(tile)));
  }
  // Today's toolbar draws its icons as masks, the rebuilt one as drawings.
  const icon = [...part.querySelectorAll('svg, .atb-ico')].find(each => each.getClientRects().length);
  if (icon) {
    const style = getComputedStyle(icon);
    out['icon colour'] = plain(icon.matches('svg') ? style.color : style.backgroundColor);
    Object.assign(out, place('icon ', icon.getBoundingClientRect()));
  }
  return out;
}

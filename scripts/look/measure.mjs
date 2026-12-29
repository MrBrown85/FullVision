// What can be measured on a page, by role and name. It runs in the browser, so it is one function that uses nothing else
// here. The Mac's pictures come with the same kind of file (LookParts.swift), less what a Mac window doesn't say.
/* global document, getComputedStyle, innerHeight, innerWidth */

/** @returns {{ role: string, name: string, x: number, y: number, w: number, h: number, size: number, weight: number,
    ink: string, fill: string, radius: number, shadow: boolean, isSeen: boolean, isFrame: boolean }[]} */
export function measure() {
  const clear = 'rgba(0, 0, 0, 0)';
  const ROLES = {
    BUTTON: 'button',
    SELECT: 'menu',
    TEXTAREA: 'field',
    H1: 'heading',
    H2: 'heading',
    H3: 'heading',
    H4: 'heading',
    A: 'link',
    SUMMARY: 'button',
  };
  const CALLED = { checkbox: 'checkbox', radio: 'radio', switch: 'switch', tab: 'tab', menuitem: 'menuitem' };
  const roleOf = el => {
    const said = el.getAttribute('role');
    if (said) return CALLED[said] ?? (said === 'button' || said === 'link' ? said : null);
    if (el.tagName === 'INPUT') return CALLED[el.type] ?? 'field';
    return ROLES[el.tagName] ?? null;
  };
  const tidy = text => (text ?? '').replace(/\s+/g, ' ').trim().slice(0, 80);
  const nameOf = el => {
    const by = el.getAttribute('aria-labelledby');
    if (by)
      return tidy(
        by
          .split(' ')
          .map(id => document.getElementById(id)?.textContent ?? '')
          .join(' '),
      );
    const said = el.getAttribute('aria-label');
    if (said) return tidy(said);
    if (el.labels?.length) return tidy(el.labels[0].textContent);
    return tidy(el.tagName === 'SELECT' ? '' : el.innerText) || tidy(el.title || el.placeholder);
  };
  const fillOf = el => {
    for (let at = el; at; at = at.parentElement) {
      const { backgroundColor } = getComputedStyle(at);
      if (backgroundColor !== clear) return backgroundColor;
    }
    return 'rgb(255, 255, 255)';
  };
  const isCard = (el, css) => css.boxShadow !== 'none' && css.backgroundColor !== clear && el.offsetWidth > 160;
  const found = [];
  for (const el of document.querySelectorAll('body *')) {
    const css = getComputedStyle(el);
    const role = roleOf(el) ?? (isCard(el, css) ? 'card' : null);
    if (!role) continue;
    const box = el.getBoundingClientRect();
    if (box.width < 2 || box.height < 2 || !el.checkVisibility({ opacityProperty: true, visibilityProperty: true }))
      continue;
    if (box.right <= 0 || box.left >= innerWidth) continue;
    const round = n => Math.round(n * 10) / 10;
    found.push({
      role,
      name:
        role === 'card' ? tidy(el.querySelector('h1, h2, h3, h4')?.textContent) || nameOf(el).slice(0, 40) : nameOf(el),
      x: round(box.x),
      y: round(box.y),
      w: round(box.width),
      h: round(box.height),
      size: Number.parseFloat(css.fontSize),
      weight: Number(css.fontWeight),
      ink: css.color,
      fill: fillOf(el),
      radius: Number.parseFloat(css.borderTopLeftRadius) || 0,
      shadow: css.boxShadow !== 'none',
      // Whether it is in the picture, and whether it is the frame's: the top bar or the student list.
      isSeen: box.bottom > 0 && box.top < innerHeight,
      isFrame: !!el.closest('nav, [aria-label="Student roster"]'),
    });
  }
  return found;
}

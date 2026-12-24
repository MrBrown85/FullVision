// A comment saved by the editor FullVision once had is HTML. This reads it into paragraphs of plain and styled words, and
// nothing else in it can get through: no tag, address or script is ever kept.

export interface Words {
  readonly text: string;
  readonly isBold: boolean;
  readonly isItalic: boolean;
  readonly isUnderlined: boolean;
}

export interface Paragraph {
  readonly isBullet: boolean;
  readonly words: readonly Words[];
}

const ENTITIES: Readonly<Record<string, string>> = { amp: '&', lt: '<', gt: '>', quot: '"', nbsp: ' ', apos: "'" };

const plain = (text: string): string =>
  text.replace(/&(?:#(\d+)|#x([0-9a-f]+)|(\w+));/gi, (all, code?: string, hex?: string, name?: string) => {
    const point = code ? Number(code) : hex ? Number.parseInt(hex, 16) : null;
    if (point !== null) return point <= 0x10ffff ? String.fromCodePoint(point) : '';
    return ENTITIES[(name ?? '').toLowerCase()] ?? all;
  });

const STYLES: Readonly<Record<string, 'isBold' | 'isItalic' | 'isUnderlined'>> = {
  b: 'isBold',
  strong: 'isBold',
  i: 'isItalic',
  em: 'isItalic',
  u: 'isUnderlined',
};
const PLAIN = { isBold: false, isItalic: false, isUnderlined: false };

export const isHtml = (saved: string): boolean => /<\/?(p|div|br|ul|ol|li|b|i|u|strong|em|span)\b[^>]*>/i.test(saved);

export function paragraphsOf(saved: string): readonly Paragraph[] {
  if (!isHtml(saved)) {
    const lines = saved.split(/\n+/).map(line => line.trim());
    return lines.filter(Boolean).map(text => ({ isBullet: false, words: [{ ...PLAIN, text }] }));
  }
  const paragraphs: { isBullet: boolean; words: Words[] }[] = [];
  let style = PLAIN;
  let current: { isBullet: boolean; words: Words[] } = { isBullet: false, words: [] };
  const begin = (isBullet: boolean) => {
    if (current.words.some(({ text }) => text.trim())) paragraphs.push(current);
    current = { isBullet, words: [] };
  };
  const bare = saved.replace(/<(script|style)\b[\s\S]*?<\/\1\s*>|<!--[\s\S]*?-->/gi, '');
  for (const [, tag, text] of bare.matchAll(/<([^>]*)>|([^<]+)/g)) {
    if (text !== undefined) {
      current.words.push({ ...style, text: plain(text).replace(/\s+/g, ' ') });
      continue;
    }
    const [, closes, name = ''] = /^(\/?)\s*(\w+)/.exec(tag ?? '') ?? [];
    const own = STYLES[name.toLowerCase()];
    if (own) style = { ...style, [own]: !closes };
    else if (/^(p|div|br|li|ul|ol|h[1-6])$/i.test(name)) begin(name.toLowerCase() === 'li' && !closes);
  }
  begin(false);
  return paragraphs;
}

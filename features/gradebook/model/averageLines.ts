/** A Class Average in a 48 px column: a level over its percent, and points over their total once they are longer than
    "7/10". '' reads as none. */
export function averageLines(text: string): readonly string[] {
  if (!text) return ['—'];
  if (text.includes(' · ')) return text.split(' · ');
  const cut = text.indexOf('/');
  return cut < 0 || text.length <= 4 ? [text] : [text.slice(0, cut), text.slice(cut)];
}

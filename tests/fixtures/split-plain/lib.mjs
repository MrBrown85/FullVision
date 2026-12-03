export const page = tags =>
  `<!doctype html>\n<html><body>\n${tags.map(t => (typeof t === 'string' && t.startsWith('<') ? t : `<script src="${t}"></script>`)).join('\n')}\n</body></html>\n`;

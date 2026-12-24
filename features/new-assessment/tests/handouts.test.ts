import { expect, it } from 'vitest';
import { handoutProblem, handoutWords, NO_HANDOUTS, withLink } from '../model/handouts.ts';

const typed = (address: string, name = '') => ({ ...NO_HANDOUTS, link: { address, name } });

it('holds a save for a file still being read or a bad address, and adds one typed and not added (L33, L34)', () => {
  expect(handoutProblem({ ...NO_HANDOUTS, isReading: true })).toMatch(/^The file is still being read\./);
  expect(handoutProblem(typed('not an address'))).toMatch(/^That isn’t a web address\./);
  expect([handoutProblem(typed(' ')), handoutProblem(NO_HANDOUTS)]).toEqual(['', '']);
  const [link] = withLink(typed('www.britannica.com/science/density/')).list;
  expect(link).toMatchObject({ title: 'britannica.com/science/density', site: 'britannica.com', isKept: false });
  expect(withLink(typed('britannica.com', ' Density  Reading ')).list[0]?.title).toBe('Density Reading');
  expect(withLink(typed('britannica.com')).link).toBeNull();
});

it('says what each one is (L29)', () => {
  const file = { key: 'a', isKept: true, title: 'Map', url: '', site: '', pages: 1, size: '52 KB' };
  expect(handoutWords({ ...file, kind: 'pdf', isUploading: true })).toBe('PDF · 1 page · Uploading');
  expect(handoutWords({ ...file, kind: 'html', isUploading: false })).toBe('Web Page · 52 KB');
});

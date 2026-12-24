import { expect, it } from 'vitest';
import { stickerClass } from '../model/stickers.ts';

it('says the class’s block once (I21)', () => {
  expect(stickerClass('Socials 10', 'C')).toBe('Socials 10 · C');
  expect(stickerClass('Block C Socials 10', 'C')).toBe('Block C Socials 10');
});

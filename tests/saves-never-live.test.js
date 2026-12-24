// The save tests write marks and delete work, so they refuse to run on the live database (e2e-saves/where.js).
import { expect, test } from 'vitest';
import { notLive, SERVER } from '../e2e-saves/where.js';

test('the save tests refuse the live database', () => {
  expect(notLive(SERVER)).toBe(SERVER);
  for (const url of ['https://novsfeqjhbleyyaztmlh.supabase.co', 'https://fullvision.ca'])
    expect(() => notLive({ ...SERVER, url }), url).toThrow('never to the live database');
});

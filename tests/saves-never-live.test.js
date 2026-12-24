// The save tests write to whatever database they are pointed at, so they refuse the live one (e2e-saves/where.js).
import { expect, test } from 'vitest';
import { whereToSave } from '../e2e-saves/where.js';

const REF = 'novsfeqjhbleyyaztmlh';
const signed = claims => `x.${Buffer.from(JSON.stringify(claims)).toString('base64url')}.x`;
const branch = {
  FV_SAVES_URL: 'https://madeupbranchref.supabase.co',
  FV_SAVES_KEY: 'sb_publishable_x',
  FV_SAVES_PASSWORD: 'x',
};

test('the save tests refuse the live database, by its address or its key, and any secret key', () => {
  expect(whereToSave(branch)).toMatchObject({ isLocal: false, url: branch.FV_SAVES_URL });
  expect(whereToSave({ SUPABASE_URL: `https://${REF}.supabase.co`, SUPABASE_KEY: 'x' }).isLocal).toBe(true);
  for (const wrong of [
    { FV_SAVES_URL: `https://${REF}.supabase.co` },
    { FV_SAVES_URL: 'https://fullvision.ca' },
    { FV_SAVES_KEY: signed({ ref: REF, role: 'anon' }) },
    { FV_SAVES_KEY: signed({ ref: 'madeupbranchref', role: 'service_role' }) },
    { FV_SAVES_KEY: 'sb_secret_x' },
    { FV_SAVES_PASSWORD: '' },
  ])
    expect(() => whereToSave({ ...branch, ...wrong }), JSON.stringify(wrong)).toThrow();
});

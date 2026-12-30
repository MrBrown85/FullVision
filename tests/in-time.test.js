/**
 * The limit on a request that hangs passes on an answer with nothing in it as it is (shared/in-time.ts). A browser gives a
 * 204 a body, there and empty, and refuses one built again with it: then nobody can sign in, and no mark is saved.
 */
import { expect, it, vi } from 'vitest';
import { fetchInTime } from '../shared/in-time.ts';

it('an answer with nothing in it comes through', async () => {
  const body = new ReadableStream({ start: controller => controller.close() });
  vi.stubGlobal('fetch', async () => ({ status: 204, statusText: '', headers: new Headers(), body }));
  const { status } = await fetchInTime('https://made-up.test/rest/v1/rpc/me', { method: 'POST', body: '{}' });
  expect(status).toBe(204);
});

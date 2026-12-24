// Signing out of the new app with a grade on its way back, which could still be undone: it is taken back first, so it is
// sent with everything else (data-api/account.ts; docs/plans/settings-parity.md, B7).
import { expect, it, vi } from 'vitest';

const order = vi.hoisted(() => []);
vi.mock('../data-api/returns.ts', () => ({ takeBackNow: () => order.push('taken back') }));
vi.mock('../data-api/open.ts', () => ({}));
vi.mock('../data-api/changes.ts', () => ({}));
vi.mock('../data-api/layer.ts', () => ({}));
vi.mock('../shared/class-copies.ts', () => ({}));
vi.mock('../shared/data-demo.ts', () => ({ inDemoMode: () => false }));
vi.mock('../shared/data-landing.ts', () => ({}));
vi.mock('../shared/data-sync-status.ts', () => ({}));
vi.mock('../shared/offline-queue.ts', () => ({}));
vi.mock('../shared/sign-in.ts', () => ({}));
vi.mock('../shared/session-calls.ts', () => ({
  session: { signOut: async ({ force }) => void order.push(force ? 'left anyway' : 'left') },
}));

it('takes the grade back before it leaves', async () => {
  const { signOut } = await import('../data-api/account.ts');
  expect(await signOut(false)).toBeNull();
  expect(order).toEqual(['taken back', 'left']);
});

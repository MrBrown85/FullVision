// Reporting and Add Work are files of their own, so the app opens sooner (routes.tsx). They come once the first page is drawn,
// and stay in memory: a press finds them whatever has become of the internet or the release since. A press that comes sooner,
// or after one failed, waits here with its page still at its own address. The router would change the address first, and
// reload the app over a half-written note if the file never came.
import { router } from './routes.tsx';

/** A press is let go after this long: a teacher at other work by then is not moved. */
const WAIT = 5000;

const soon = (after: number) => new Promise<void>(done => setTimeout(done, after));

/** Those still to come. The router's `lazyRouteComponent` drops its `preload` once the file is in. */
const waiting = (routes: ReturnType<typeof router.getMatchedRoutes>[0] = Object.values(router.routesById)) =>
  routes.flatMap(
    ({ options }) => (options.component && 'preload' in options.component && options.component.preload) || [],
  );

/** Asks for what is still to come. What failed is asked for again; what is on its way is not asked for twice. One at a
    time: Safari, left in the middle of several, can be stuck on its way to the next address. */
async function bring(loads = waiting()): Promise<void> {
  for (const load of loads) await load();
}

/** Until then the first page has the device to itself. */
async function firstDrawn(): Promise<void> {
  await new Promise<void>(done => {
    const stop = router.subscribe('onResolved', () => {
      stop();
      done();
    });
  });
  await Promise.race([new Promise(done => requestAnimationFrame(done)), soon(500)]);
  await soon(0);
}

/** To be asked before the router is first drawn. */
export async function bringPages(): Promise<void> {
  await firstDrawn();
  let last = 0;
  const stop = router.history.block({
    enableBeforeUnload: false,
    blockerFn: async ({ currentLocation, nextLocation }) => {
      if (nextLocation.pathname === currentLocation.pathname) return false;
      const press = (last += 1);
      const its = () => waiting(router.getMatchedRoutes(nextLocation.pathname)[0]);
      bringAll().catch(reportError);
      await Promise.race([bring(its()), soon(WAIT)]);
      return press !== last || its().length > 0;
    },
  });
  /** With both in, a press is the router's alone. */
  async function bringAll(): Promise<void> {
    await bring();
    if (!waiting().length) stop();
  }
  await bringAll();
}

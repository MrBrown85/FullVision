// Reporting and Add Work are files of their own, so the app opens sooner (routes.tsx). They come once the first page is drawn,
// and stay in memory: a press finds them whatever has become of the internet or the release since.
import { router } from './routes.tsx';

const soon = (after: number) => new Promise<void>(done => setTimeout(done, after));

/** Those still to come. The router's `lazyRouteComponent` drops its `preload` once the file is in. */
const waiting = () =>
  Object.values(router.routesById).flatMap(
    ({ options }) => (options.component && 'preload' in options.component && options.component.preload) || [],
  );

/** One at a time: Safari, left in the middle of several, can be stuck on its way to the next address. */
async function bring(): Promise<void> {
  for (const load of waiting()) await load();
}

/** For one that failed. */
function bringAgain(): void {
  if (document.visibilityState === 'visible') bring().catch(reportError);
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
  addEventListener('online', bringAgain);
  document.addEventListener('visibilitychange', bringAgain);
  await bring();
}

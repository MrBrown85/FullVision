// The one signal that says something changed. React and Swift both listen to it. Everything the data layer saves, loads
// or renames passes here, whoever caused it: this screen, another tab, or the server.
import { fieldsOf, textOf } from './check.ts';
import './layer.ts';
import { hearData } from '../shared/data-heard.ts';
import { _invalidateAndRerender, GB } from '../shared/data.ts';
import { v2Queue } from '../shared/offline-queue.ts';
import { note, noteMoved } from './news.ts';

export { dataVersion, kept, keptAsked, keptForStudent, noteChoice, onChange, rowKeyOf } from './news.ts';
export type { Moved, News } from './news.ts';

hearData((what, onlyStudent) => note(what === 'data' ? { data: true, onlyStudent } : { saving: true }));
v2Queue.subscribe(() => note({ saving: true }));
document.addEventListener('fv:id-rekeyed', event => {
  const detail = fieldsOf('detail' in event ? event.detail : null);
  noteMoved({ from: textOf(detail['from']), to: textOf(detail['to']) });
});

/** What is on screen was changed elsewhere: on another device, in another tab, or by the server. It waits until nobody is
    typing or pressing, so a screen that is drawn afresh loses neither. For the phone app, whose own presses change its
    screen in place. One screen hears it at a time. */
export const onElsewhere = (hear: () => void): void => GB.registerMobileRerender(hear);
/** Has it draw afresh now, for something this layer read late and tells nobody of. */
export const tellElsewhere = (): void => _invalidateAndRerender();

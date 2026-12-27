// The one signal that says something changed. React and Swift both listen to it. Everything the data layer saves, loads
// or renames passes here, whoever caused it: this screen, another tab, or the server.
import { fieldsOf, textOf } from './check.ts';
import './layer.ts';
import { hearData } from '../shared/data-heard.ts';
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

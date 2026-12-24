// scripts/feature-inventory.mjs --teacher (scripts/feature-inventory-teacher.mjs): on a tiny phone app, it finds the
// RPC a phone file reaches through a shared function, leaves out one nothing reaches, and reads the screen's labels
// and sentences; and once a Swift app names them, it says so.
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import {
  compareInventories,
  desktopInventory,
  reactInventory,
  teacherInventory,
} from '../scripts/feature-inventory-teacher.mjs';

function app(files) {
  const root = mkdtempSync(join(tmpdir(), 'fv-inventory-'));
  for (const [p, text] of Object.entries(files)) {
    mkdirSync(dirname(join(root, p)), { recursive: true });
    writeFileSync(join(root, p), text);
  }
  return root;
}

const PHONE = {
  'types/database.d.ts': `export type Database = {
  public: {
    Tables: {};
    Functions: {
      save_thing: { Args: { p_id: string }; Returns: undefined };
      list_things: {
        Args: { p_id: string };
        Returns: Json;
      };
      never_named: { Args: Record<string, never>; Returns: undefined };
    };
  };
};
`,
  'teacher-mobile/entry.js': "import '../shared/data-things.ts';\nimport './tab-grade.ts';\n",
  'shared/data-things.ts': `
// The return type's braces come before the body's.
export function saveThingNow(id: string, opts?: { force?: boolean }): Promise<{ ok: boolean }> {
  return _writeRpc('save_thing', { p_id: id });
}
export function nobodyAsks() {
  return _rpcOrNoop('list_things', {});
}
`,
  'teacher-mobile/tab-grade.ts': `
export function draw() {
  return '<button data-action="save">Save This Thing</button><p class="m-empty">Nothing to grade yet.</p>';
}
document.addEventListener('click', () => saveThingNow('x'));
`,
};

describe('feature inventory, teacher mode', () => {
  let root;
  afterEach(() => root && rmSync(root, { recursive: true, force: true }));

  it('finds the RPC a phone screen reaches, and the screen’s labels and sentences', () => {
    root = app(PHONE);
    const inv = teacherInventory({ root });
    const save = inv.calls.find(c => c.call === 'save_thing');
    expect(save.phone).toEqual([{ file: 'teacher-mobile/tab-grade.ts', screen: 'Grade', via: ['saveThingNow'] }]);
    expect(save.sites).toEqual([{ file: 'shared/data-things.ts', fn: 'saveThingNow' }]);
    expect(inv.calls.find(c => c.call === 'list_things').phone).toEqual([]);
    expect(inv.calls.some(c => c.call === 'never_named')).toBe(false);

    const grade = inv.screens.find(s => s.screen === 'Grade').files[0];
    expect(grade.labels).toEqual([{ words: 'Save This Thing', swift: false }]);
    expect(grade.sentences).toEqual([{ words: 'Nothing to grade yet.', swift: false }]);
    expect(grade.calls).toEqual(['save_thing']);
    expect(inv.swift.exists).toBe(false);
  });

  it('marks what the Swift app names once there is one', () => {
    root = app({
      ...PHONE,
      'ios/TeacherApp/GradeView.swift': 'let rpc = "save_thing"\nText("Save This Thing")\n',
    });
    const inv = teacherInventory({ root });
    expect(inv.swift.exists).toBe(true);
    expect(inv.calls.find(c => c.call === 'save_thing').swift).toBe(true);
    const grade = inv.screens.find(s => s.screen === 'Grade').files[0];
    expect(grade.labels[0].swift).toBe(true);
    expect(grade.sentences[0].swift).toBe(false);
  });
});

// Today's desktop app beside the rebuilt web app: words written three ways, and a server call each side reaches by name.
const BOTH = {
  'types/database.d.ts': PHONE['types/database.d.ts'],
  'shared/data-things.ts': `
export function saveThingNow(id: string) {
  return _writeRpc('save_thing', { p_id: id });
}
export function listThings() {
  return _rpcOrNoop('list_things', {});
}
`,
  'teacher/entry.js': "import './dash-tile.ts';\n",
  'teacher/dash-tile.ts': `
import { listThings, saveThingNow } from '../shared/data-things.ts';
function oldLine() {
  return 'Nobody calls this one.';
}
export function draw(n: number) {
  listThings();
  return '<button class="btn is-quiet" title="Saves it">Save ' + n + ' Things</button><p>Listen to All</p><p>Nothing to grade.</p>';
}
document.addEventListener('click', () => { draw(2); saveThingNow('x'); });
`,
  'app/main.tsx': "import { DashboardPage } from './DashboardPage.tsx';\nstart(<DashboardPage />);\n",
  'app/DashboardPage.tsx': `
import { saveThingNow } from '../shared/data-things.ts';
import { LABELS } from '../features/dashboard/model/labels.ts';
export function DashboardPage() {
  const n = 2;
  return (
    <main className="btn is-quiet">
      <button title={LABELS.saves} onClick={() => saveThingNow('x')}>
        Save {n} Things
      </button>
      <p>{LABELS.nothing}</p>
      <p>Checking for updates…</p>
    </main>
  );
}
`,
  'features/dashboard/model/labels.ts':
    "export const LABELS = { saves: 'Saves it', nothing: 'Nothing to Grade' } as const;\n",
};

describe('feature inventory, today’s desktop app beside the rebuilt one', () => {
  it('lists what one page has and the other lacks', () => {
    const root = app(BOTH);
    const { Dashboard } = compareInventories(desktopInventory({ root }), reactInventory({ root }));
    rmSync(root, { recursive: true, force: true });
    expect(Dashboard.callsMissing.map(c => c.call)).toEqual(['list_things']);
    expect(Dashboard.callsNew).toEqual([]);
    expect(Dashboard.missing.map(w => w.words)).toEqual(['Listen to All']);
    expect(Dashboard.changed.map(w => [w.words, w.as])).toEqual([['Nothing to grade.', 'Nothing to Grade']]);
    expect(Dashboard.newOnly.map(w => w.words)).toEqual(['Checking for updates…']);
  });
});

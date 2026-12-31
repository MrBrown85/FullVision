/**
 * Split Here's contract (tests/helpers/rec-split-contract.js) against the live half: RecData (s/rec-data.ts,
 * s/rec-shape.ts) over s/rec-data-live.ts, asking the real student-submit handler (handler.ts, recording-routes.ts,
 * rec-shape.ts), whose database and bucket answer as 2026120203_split_recording_part.sql (git tag before-lean) does
 * (tests/helpers/fake-rec-database.js). The same suite the Demo half passes, so Edit a Part's split works live.
 */
import { afterEach, beforeAll, describe, vi } from 'vitest';
import { appSource } from './helpers/app-source.js';
import { runInThisContext } from 'vm';
import { makeHandler as makeRealHandler } from '../supabase/functions/student-submit/handler.ts';
import { tokensAtTheDatabase } from './helpers/session-hash.js';
import { fakeRecWorld } from './helpers/fake-rec-database.js';
import { describeSplitContract } from './helpers/rec-split-contract.js';

const load = file => runInThisContext(appSource(file), { filename: file });
const makeHandler = tokensAtTheDatabase(makeRealHandler);
const URL_ = 'https://x.supabase.co/functions/v1/student-submit?forceFunctionRegion=ca-central-1';
const PHONE = 's'.repeat(64);

describe('Split Here, the live half through the real edge function', () => {
  beforeAll(() => {
    [
      's/rec-data-files.ts',
      's/rec-data-split.ts',
      's/rec-data.ts',
      's/rec-shape.ts',
      's/rec-words.ts',
      's/rec-data-live.ts',
    ].forEach(load);
  });
  afterEach(() => vi.unstubAllGlobals());

  describeSplitContract(async () => {
    location.hash = '';
    const world = fakeRecWorld();
    const handle = makeHandler({ region: 'ca-central-1', ipKey: 'k', store: world.store, db: world.db, log: () => {} });
    window.StudentPage = {
      askClass: async (route, body) => {
        const res = await handle(
          new Request(URL_, {
            method: 'POST',
            headers: {
              'content-type': 'application/json',
              origin: 'https://fullvision.ca',
              'cf-connecting-ip': '203.0.113.7',
            },
            body: JSON.stringify(Object.assign({ route, session: PHONE, enrollment_id: world.me }, body)),
          }),
        );
        return res.json();
      },
    };
    vi.stubGlobal('fetch', async () => new Response(new Blob(['RIFF'], { type: 'audio/webm' }), { status: 200 }));
    const D = window.RecData;
    return {
      D,
      aid: world.piece,
      async start() {
        return { mine: world.stored(world.me), partners: world.stored(world.partner) };
      },
      async record() {
        // A new part, recorded and stored, sits at the end (rec-part-start's place).
        return world.stored(world.me, 15000);
      },
      fileOf: async pid => world.pathOf(pid),
      kept: async path => world.kept(path),
      send: () => D.send(world.piece, {}),
    };
  });
});

/**
 * Split Here's contract (tests/helpers/rec-split-contract.js) against RecData's Demo half (s/rec-data.js,
 * s/rec-data-split.js): a recorded part's file is an object URL, let go only when no part plays it any more.
 */
import { afterEach, beforeAll, describe, vi } from 'vitest';
import { appSource } from './helpers/app-source.js';
import { runInThisContext } from 'vm';
import { describeSplitContract } from './helpers/rec-split-contract.js';

const load = file => runInThisContext(appSource(file), { filename: file });

describe('Split Here, Demo Mode', () => {
  let revoked;
  beforeAll(() => {
    ['s/rec-data-files.js', 's/rec-data-split.js', 's/rec-data.js'].forEach(load);
  });
  afterEach(() => vi.restoreAllMocks());

  describeSplitContract(async () => {
    revoked = [];
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation(u => revoked.push(u));
    const D = window.RecData;
    const aid = D.demo('partner'); // dp-1 is mine, dp-2 the partner's (Jordan)
    return {
      D,
      aid,
      async start() {
        await D.deletePart(aid, 'dp-1');
        const blob = new Blob([new Uint8Array(64)], { type: 'audio/webm' });
        const mine = (await D.addPart(aid, { blob, mime: 'audio/webm', ms: 60000, peaks: [10, 20], name: '' })).id;
        await D.movePart(aid, mine, 'dp-2');
        return { mine, partners: 'dp-2' };
      },
      async record() {
        const blob = new Blob([new Uint8Array(32)], { type: 'audio/webm' });
        return (await D.addPart(aid, { blob, mime: 'audio/webm', ms: 15000, peaks: [5], name: 'Ad Break' })).id;
      },
      fileOf: async id => (await D.urls(aid))[id],
      kept: async file => !revoked.includes(file),
      send: () => D.send(aid, {}),
    };
  });
});

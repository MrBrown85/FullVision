// ios/test.sh runs no phone test while a simulator holds a FullVision sign-in (ios/no-sign-in.py).
import { spawnSync } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

let home;
beforeEach(() => {
  home = mkdtempSync(join(tmpdir(), 'no-sign-in-'));
});
afterEach(() => rmSync(home, { recursive: true, force: true }));

const MAKE = `
import pathlib, plistlib, sqlite3, sys
phone, started, groups = pathlib.Path(sys.argv[1]), sys.argv[2] == 'started', sys.argv[3:]
phone.mkdir(parents=True)
about = {'name': 'Made-Up Phone'}
if started: about['lastBootedAt'] = 'now'
(phone / 'device.plist').write_bytes(plistlib.dumps(about))
if groups:
    kept = phone / 'data/Library/Keychains'
    kept.mkdir(parents=True)
    db = sqlite3.connect(kept / 'keychain-2-debug.db')
    db.execute('create table genp (agrp text)')
    db.executemany('insert into genp values (?)', [(g,) for g in groups])
    db.commit()
`;
const phone = (id, started, ...groups) => {
  const at = join(home, 'Library/Developer/CoreSimulator/Devices', id);
  const made = spawnSync('python3', ['-c', MAKE, at, started, ...groups], { encoding: 'utf8' });
  expect(made.stderr).toBe('');
  return at;
};

/** Runs ios/test.sh with this home folder and an xcodebuild that only leaves a note that it ran. */
const run = () => {
  const bin = join(home, 'bin');
  mkdirSync(bin);
  const ran = join(home, 'ran');
  writeFileSync(join(bin, 'xcrun'), '#!/bin/sh\necho "iPhone 17 (made up)"\n');
  writeFileSync(join(bin, 'xcodebuild'), `#!/bin/sh\ntouch '${ran}'\n`);
  for (const name of ['xcrun', 'xcodebuild']) chmodSync(join(bin, name), 0o755);
  const env = { ...process.env, HOME: home, PATH: `${bin}:${process.env.PATH}`, DEVELOPER_DIR: '/made-up/Xcode.app' };
  const { status, stderr } = spawnSync('bash', [resolve('ios/test.sh'), 'iPhone 17', 'students'], {
    env,
    encoding: 'utf8',
  });
  return { status, stderr, tested: existsSync(ran) };
};

describe('phone tests and a signed-in simulator', () => {
  it('stops before any test, and names the simulator', () => {
    phone('A', 'started', 'apple');
    phone('B', 'started', 'apple', 'ca.fullvision.teacher');
    const { status, stderr, tested } = run();
    expect(status).toBe(3);
    expect(tested).toBe(false);
    expect(stderr).toContain('signed in to a FullVision app on the simulator Made-Up Phone (B).');
    expect(stderr).not.toContain('(A)');
  });

  it('runs the tests when nobody is signed in', () => {
    phone('A', 'started', 'apple');
    expect(run()).toEqual({ status: 0, stderr: '', tested: true });
  });

  it('runs the tests where no simulator was ever started, or there is none', () => {
    phone('A', 'never');
    expect(run()).toEqual({ status: 0, stderr: '', tested: true });
  });

  it('stops at a keychain it cannot read, and at one that is missing from a simulator that was started', () => {
    writeFileSync(join(phone('A', 'started', 'apple'), 'data/Library/Keychains/keychain-2-debug.db'), 'not a database');
    phone('B', 'started');
    const { status, stderr, tested } = run();
    expect(status).toBe(3);
    expect(tested).toBe(false);
    expect(stderr).toContain('(A): file is not a database');
    expect(stderr).toContain('(B): it has been started');
  });
});

#!/usr/bin/env bash
# Tests TeacherKit, the engine the teachers' iPhone app is built on: saves kept in the store, the sign-in and crash
# reports. It runs on the Mac itself, with no simulator. npm ci first.
set -euo pipefail
cd "$(dirname "$0")/.."
# One run at a time on a Mac: two side by side starve each other until tests give up waiting. A second run waits here
# for the first to end.
if [ -z "${FV_KIT_TESTS_TURN:-}" ] && command -v lockf >/dev/null; then
  FV_KIT_TESTS_TURN=1 exec lockf -k -t 1500 /tmp/fullvision-kit-tests.lock bash ios/test-kit.sh
fi
# What earlier runs left in the temporary folder, once it is a day old: a run now clears up after itself (Scratch.swift),
# but one that dies can't, and 110 GB of the tests' stores had filled this Mac's disk (Dec 24 2026). Only names the tests
# make: a run's own folder, and, from before it had one, add-work-UUID and a folder named by a UUID with a store or the
# data layer in it.
bash ios/clear-test-files.sh "$(getconf DARWIN_USER_TEMP_DIR 2>/dev/null || true)"
# Swift's test library is Xcode's: the Command Line Tools alone do not have it.
case "${DEVELOPER_DIR:-$(xcode-select -p)}" in
  *Xcode*) ;;
  *) [ -d /Applications/Xcode.app ] && export DEVELOPER_DIR=/Applications/Xcode.app/Contents/Developer ;;
esac
# The iPhone app's own pack, for TeacherKit's tests, with what their server knows (TeacherKitTests/OneClass.swift): the sample
# class and the teacher's own things, as the new database's `exchange` gives them whole. In a folder of their own, not
# where the app's own build looks.
node scripts/build-teacher-pack.mjs --out ios/build/kit-pack
node --input-type=module - <<'JS'
import { readFileSync, writeFileSync } from 'node:fs';
import { movedTo, sampleOf } from './layer/demo/sample.ts';
import { demoServer } from './layer/demo/server.ts';
const teacher = 'aaaaaaaa-0000-4000-8000-00000000000a';
const now = () => Date.now();
const sample = movedTo(JSON.parse(readFileSync('data-api/sampleClass.json', 'utf8')), now());
const held = { [sample.id]: sampleOf(sample), [teacher]: { things: sample.own } };
const server = demoServer({ now, classIds: () => [sample.id], classOf: id => held[id], isOwn: id => id === teacher });
const whole = {};
for (const classId of Object.keys(held))
  whole[classId] = await server.exchange({ device: 'build', classId, since: null, changes: [] });
writeFileSync('ios/build/kit-pack/answers.json', JSON.stringify({ my_classes: await server.classes(), exchange: whole }));
JS
# The Swift that asks the pack, which is never committed.
node scripts/door-swift.mjs
# Four tests at once in a package. Each test runs the web's data layer in its own JavaScript engine, and with every
# test's engine asking for memory at the same moment the system's JavaScript library stops the run inside its own
# allocator (signal 5 in pas_bitfit_directory_get_first_free_view: nine times on Dec 22 2026, on main too, more often
# the busier the Mac). Four is also faster than all at once. That crash alone earns one more go; a failed test does not,
# nor does a Swift fatal error, which is signal 5 too but names a Swift file and its line (Dec 24 2026).
export SWT_EXPERIMENTAL_MAXIMUM_PARALLELIZATION_WIDTH=4
# With this set the system's JavaScript library asks the system for its memory, and not its own allocator, which is where
# those stops are. On the second Mac (macOS 26.7.3, Dec 24 2026) a fresh process that only started four engines together
# was stopped 6 times in 120 without it, and none in 120 with it. What it does not cover: the tests are then not on the
# allocator a teacher's app uses. The app has one engine, and one alone was not stopped in 60, which is not proof.
# A run that is stopped prints where (Stops.swift).
export Malloc=1
# LC_ALL=C on each line that reads a log: a crash can cut a "✔" in half, and Apple's grep passes over a line with half a
# character in it. The crash of Dec 23 2026 got no second go that way.
# GitHub's Macs take four to five times as long as Colin's, and the tests' waits ran out there with all at once (Dec 26
# 2026). So there they go one at a time, and each waits longer.
one_by_one=()
if [ "${RUNNER_ENVIRONMENT:-}" = github-hosted ]; then
  export FV_SLOW_MAC=1
  one_by_one=(--no-parallel)
fi
# Each test is named as it starts, so a run that hangs says where (one hung for 19 minutes on Dec 23 and named nothing).
tested() {
  local package=$1 log="ios/build/$1-tests.log"
  for _ in 1 2; do
    if xcrun swift test --package-path "ios/$package" --scratch-path "ios/build/$package" \
      ${one_by_one[@]+"${one_by_one[@]}"} 2>&1 \
      | tee "$log"; then
      # A test that ends the app ends the run too, and Swift calls that a success: only its last line says all ran.
      LC_ALL=C grep -qE 'Test run with [1-9][0-9]* tests? .*passed' "$log" && return
      echo "::error::$package: the tests stopped before the end."
      return 1
    fi
    LC_ALL=C grep -q 'unexpected signal code 5' "$log" || return 1
    if LC_ALL=C grep -aE '\.swift:[0-9]+: Fatal error' "$log"; then
      echo "::error::$package: a Swift fatal error stopped the tests before the end."
      return 1
    fi
    echo "::warning::$package: the JavaScript library stopped the tests (signal 5). Running them once more."
  done
  return 1
}
tested TeacherKit

#!/usr/bin/env bash
# Tests what the Mac app is made of (TeacherKit, TeacherDesk) and builds it, with no simulator. npm ci first.
# It leaves the app at ios/build/mac/Build/Products/Debug/FullVision.app.
#   bash ios/test-mac.sh TeacherKit     the engine's tests alone, which the teachers' iPhone app is built on: no Mac app
set -euo pipefail
cd "$(dirname "$0")/.."
# One run at a time on a Mac. Every screen test takes its turn on the one main thread, and two runs side by side (a pull
# request's and main's nightly, twice on Dec 23 2026) starved each other until tests gave up waiting, different ones
# each time. A second run waits here for the first to end.
if [ -z "${FV_MAC_TESTS_TURN:-}" ] && command -v lockf >/dev/null; then
  FV_MAC_TESTS_TURN=1 exec lockf -k -t 1500 /tmp/fullvision-mac-tests.lock bash ios/test-mac.sh "$@"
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
const sample = movedTo(JSON.parse(readFileSync('door/sampleClass.json', 'utf8')), now());
const held = { [sample.id]: sampleOf(sample), [teacher]: { things: sample.own } };
const server = demoServer({ now, classIds: () => [sample.id], classOf: id => held[id], isOwn: id => id === teacher });
const whole = {};
for (const classId of Object.keys(held))
  whole[classId] = await server.exchange({ device: 'build', classId, since: null, changes: [] });
writeFileSync('ios/build/kit-pack/answers.json', JSON.stringify({ my_classes: await server.classes(), exchange: whole }));
JS
# The Swift that asks the pack, which is never committed.
node scripts/door-swift.mjs
if [ "${1:-}" != TeacherKit ]; then
  # The Mac app's pack, on the old data layer, and the one class its tests' server knows (StandInServer.swift).
  node scripts/build-door-pack.mjs --out ios/build/door-pack
  node --input-type=module - <<'JS'
import { readFileSync, writeFileSync } from 'node:fs';
import { MADE_CLASS } from './features/print-reports/tests/madePaper.ts';
import { syntheticClass } from './tests/eval-fixture.js';
const bundle = syntheticClass();
const teacher = { id: 'aaaaaaaa-0000-4000-8000-00000000000a', email: 't@example.ca' };
const answers = { bootstrap_teacher: teacher, list_teacher_courses: [bundle.gradebook.course], get_class_bundle: bundle };
writeFileSync('ios/build/door-pack/answers.json', JSON.stringify(answers));
// The class the report sheets are tried on, and how tall each part is and what goes on each side in Chrome
// (TeacherDeskTests/ReportPaperTests.swift).
const web = JSON.parse(readFileSync('features/print-reports/tests/sides.json', 'utf8'));
writeFileSync('ios/build/door-pack/report-class.json', JSON.stringify({ reports: MADE_CLASS, ...web }));
JS
fi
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
# GitHub's Macs take four to five times as long as Colin's. All at once there, the tests' waits ran out while the one main
# thread drew other tests' windows (Dec 26 2026): 11 of 553 failed. So there they go one at a time, each waits longer, and
# the suites that press keys and buttons in a window as fast as a person are left out: the same nine tests in them failed
# in both runs that day, and they took over an hour. The Grader's stay. (Colin, Dec 26 2026: "Shorter set on GitHub".)
# `bash ios/test-mac.sh` on any other Mac still runs every test.
TOO_FAST_FOR_GITHUB='\.(AddWorkHands|AssignmentsKeys|ClassListKeys|GradebookKeysProof|GradebookMenu|GradebookMenuProof'
TOO_FAST_FOR_GITHUB+='|GradebookSpeed|GradebookTyping|HouseMenu|LeftForm|PrintReportsTyping|PrintReportsWindow|QuizHand'
TOO_FAST_FOR_GITHUB+='|QuizKeys|ReportingPress)Tests/'
one_by_one=()
if [ "${RUNNER_ENVIRONMENT:-}" = github-hosted ]; then
  export FV_SLOW_MAC=1
  one_by_one=(--no-parallel)
fi
# Each test is named as it starts, so a run that hangs says where (one hung for 19 minutes on Dec 23 and named nothing).
tested() {
  local package=$1 log="ios/build/$1-tests.log"
  shift
  for _ in 1 2; do
    if xcrun swift test --package-path "ios/$package" --scratch-path "ios/build/$package" \
      ${one_by_one[@]+"${one_by_one[@]}"} "$@" 2>&1 \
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
# The packages' downloads one at a time, before the two test runs start together. Both need Sentry's frameworks, and
# on a Mac that has never built them (GitHub's, Dec 23 2026) the two runs downloaded them into Swift's one shared
# cache at once: the second found each file "already exists in file system" and the build stopped.
packages=(TeacherKit TeacherDesk)
[ "${1:-}" != TeacherKit ] || packages=(TeacherKit)
for package in "${packages[@]}"; do
  xcrun swift package resolve --package-path "ios/$package" --scratch-path "ios/build/$package"
done
if [ "${1:-}" = TeacherKit ]; then
  tested TeacherKit
  exit
fi
# Every group runs, whatever failed before it: one push then says all there is to fix.
failed=
run() { tested "$@" || failed=1; }
# TeacherDesk's suites in three groups, one after another, each a run of its own. In one run of 403 tests what every page
# leaves behind slowed those after it, and another two or three waits ran out each time (Dec 24 2026). A name is matched
# whole, from its dot to its slash, as a test's own name can have any of these words in it. A new suite is in the last.
ALONE='GradebookSpeedTests|GraderTests|AssignmentsKeysTests'
[ -z "${FV_SLOW_MAC:-}" ] || ALONE+="|$TOO_FAST_FOR_GITHUB"
GRID='\.(Gradebook|ClassResults|PrintGrades|Grid)[A-Za-z]*/'
PAGES='\.(Dashboard|Student|Observations|Bulletins|AddObservation|Reporting|ReportPaper)[A-Za-z]*/'
tested TeacherKit &
kit=$!
if [ -n "${FV_SLOW_MAC:-}" ]; then wait "$kit" || failed=1; fi
run TeacherDesk --filter "$GRID" --skip "$ALONE"
if [ -z "${FV_SLOW_MAC:-}" ]; then wait "$kit" || failed=1; fi
run TeacherDesk --filter "$PAGES" --skip "$ALONE"
run TeacherDesk --skip "$ALONE|$GRID|$PAGES"
# The Grader's by themselves. Beside the other suites, the one that types in the comment lost letters twice, and once a
# letter it typed landed in a box another suite had opened (Dec 23 2026).
run TeacherDesk --filter GraderTests
if [ -z "${FV_SLOW_MAC:-}" ]; then
  # So do those that type down an open card: a key waits up to ten seconds for the next box, and beside 200 other tests that
  # ran out before the last four of 23 comments (Dec 25 2026).
  run TeacherDesk --filter AssignmentsKeysTests
  # The speed tests by themselves, once the rest are done. Every screen's work is on the one main thread, so a test
  # running beside them adds its own time to theirs: a typed mark went over its 100 ms twice in five runs that way.
  run TeacherDesk --filter GradebookSpeedTests
fi
[ -z "$failed" ] || exit 1
if [ -n "${GITHUB_STEP_SUMMARY:-}" ]; then
  LC_ALL=C grep -E ' in [0-9]+ ms$' ios/build/TeacherDesk-tests.log | LC_ALL=C sed 's/^/- /' >> "$GITHUB_STEP_SUMMARY" || true
fi
# The app itself, signed for this Mac alone.
xcodebuild build -project ios/TeacherApp.xcodeproj -scheme TeacherMac -destination "platform=macOS" \
  -derivedDataPath ios/build/mac -quiet

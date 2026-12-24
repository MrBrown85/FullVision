#!/usr/bin/env bash
# Tests what the Mac app is made of (TeacherKit, TeacherDesk) and builds it, with no simulator. npm ci first.
# It leaves the app at ios/build/mac/Build/Products/Debug/FullVision.app.
set -euo pipefail
cd "$(dirname "$0")/.."
# One run at a time on a Mac. Every screen test takes its turn on the one main thread, and two runs side by side (a pull
# request's and main's nightly, twice on Dec 23 2026) starved each other until tests gave up waiting, different ones
# each time. A second run waits here for the first to end.
if [ -z "${FV_MAC_TESTS_TURN:-}" ] && command -v lockf >/dev/null; then
  FV_MAC_TESTS_TURN=1 exec lockf -k -t 1500 /tmp/fullvision-mac-tests.lock bash ios/test-mac.sh "$@"
fi
# Swift's test library is Xcode's: the Command Line Tools alone do not have it.
case "${DEVELOPER_DIR:-$(xcode-select -p)}" in
  *Xcode*) ;;
  *) [ -d /Applications/Xcode.app ] && export DEVELOPER_DIR=/Applications/Xcode.app/Contents/Developer ;;
esac
node scripts/build-door-pack.mjs --out ios/build/door-pack
# The Swift that asks the pack, which is never committed.
node scripts/door-swift.mjs
# The one class the tests' server knows (TeacherKitTests/OneClass.swift).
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
# Four tests at once in a package. Each test runs the web's data layer in its own JavaScript engine, and with every
# test's engine asking for memory at the same moment the system's JavaScript library stops the run inside its own
# allocator (signal 5 in pas_bitfit_directory_get_first_free_view: nine times on Dec 22 2026, on main too, more often
# the busier the Mac). Four is also faster than all at once. That crash alone earns one more go; a failed test does not.
export SWT_EXPERIMENTAL_MAXIMUM_PARALLELIZATION_WIDTH=4
# LC_ALL=C on each line that reads a log: a crash can cut a "✔" in half, and Apple's grep passes over a line with half a
# character in it. The crash of Dec 23 2026 got no second go that way.
# Each test is named as it starts, so a run that hangs says where (one hung for 19 minutes on Dec 23 and named nothing).
tested() {
  local package=$1 log="ios/build/$1-tests.log"
  shift
  for _ in 1 2; do
    if xcrun swift test --package-path "ios/$package" --scratch-path "ios/build/$package" "$@" 2>&1 \
      | tee "$log"; then
      # A test that ends the app ends the run too, and Swift calls that a success: only its last line says all ran.
      LC_ALL=C grep -qE 'Test run with [1-9][0-9]* tests? .*passed' "$log" && return
      echo "::error::$package: the tests stopped before the end."
      return 1
    fi
    LC_ALL=C grep -q 'unexpected signal code 5' "$log" || return 1
    echo "::warning::$package: the JavaScript library stopped the tests (signal 5). Running them once more."
  done
  return 1
}
# The packages' downloads one at a time, before the two test runs start together. Both need Sentry's frameworks, and
# on a Mac that has never built them (GitHub's, Dec 23 2026) the two runs downloaded them into Swift's one shared
# cache at once: the second found each file "already exists in file system" and the build stopped.
for package in TeacherKit TeacherDesk; do
  xcrun swift package resolve --package-path "ios/$package" --scratch-path "ios/build/$package"
done
jobs=()
for package in TeacherKit TeacherDesk; do
  tested "$package" --skip 'GradebookSpeedTests|GradebookFilterProofTests|GradebookChipProofTests|ObservationsPanelTests|GraderTests|PrintGradesLostProcessTests' &
  jobs+=($!)
done
for job in "${jobs[@]}"; do wait "$job"; done
# The tests that open a panel (a popover) by themselves: a sheet opening on any window makes the Mac close every panel in
# the app, and other tests open sheets. A new suite that opens one is named here and in the --skip above.
tested TeacherDesk --filter 'GradebookFilterProofTests|GradebookChipProofTests|ObservationsPanelTests'
# The Grader's by themselves. Beside the other suites, the one that types in the comment lost letters twice, and once a
# letter it typed landed in a box another suite had opened (Dec 23 2026).
tested TeacherDesk --filter GraderTests
# It ends the process WebKit draws its pages in, which another test's page can share.
tested TeacherDesk --filter PrintGradesLostProcessTests
# The speed tests by themselves, once the rest are done. Every screen's work is on the one main thread, so a test
# running beside them adds its own time to theirs: a typed mark went over its 100 ms twice in five runs that way.
tested TeacherDesk --filter GradebookSpeedTests
if [ -n "${GITHUB_STEP_SUMMARY:-}" ]; then
  LC_ALL=C grep -E ' in [0-9]+ ms$' ios/build/TeacherDesk-tests.log | LC_ALL=C sed 's/^/- /' >> "$GITHUB_STEP_SUMMARY" || true
fi
# The app itself, signed for this Mac alone.
xcodebuild build -project ios/TeacherApp.xcodeproj -scheme TeacherMac -destination "platform=macOS" \
  -derivedDataPath ios/build/mac -quiet

#!/usr/bin/env bash
# Builds the iPhone apps and runs their tests in the simulator. A name picks the simulator: bash ios/test.sh "iPhone 17"
# Then students or teachers picks one app; what follows that goes to the teachers' xcodebuild (CI picks tests there).
set -euo pipefail
cd "$(dirname "$0")"
# The simulator is Xcode's: the Command Line Tools alone do not have it.
case "${DEVELOPER_DIR:-$(xcode-select -p)}" in
  *Xcode*) ;;
  *) [ -d /Applications/Xcode.app ] && export DEVELOPER_DIR=/Applications/Xcode.app/Contents/Developer ;;
esac
NAME="${1:-iPhone 17}"
APP="${2:-both}"
shift $(($# < 2 ? $# : 2))
# A CI Mac that has just started can take minutes to list its simulators (Dec 20 2026).
for _ in $(seq 30); do
  if xcrun simctl list devices available | grep -F "$NAME (" >/dev/null; then break; fi
  echo "Waiting for the $NAME simulator"
  sleep 10
done
# Boots it and waits until it has finished starting. A first launch on one still starting has failed with
# "No such process", and the retry in the same run with it (issue 3316).
xcrun simctl bootstatus "$NAME" -b
# -skipPackagePluginValidation: the contract's Swift is made by Apple's generator, a build plugin Xcode asks about once.
if [ "$APP" != teachers ]; then
  xcodebuild test -project StudentApp.xcodeproj -scheme StudentApp -destination "platform=iOS Simulator,name=$NAME" \
    -derivedDataPath build -skipPackagePluginValidation -quiet
fi
# The teacher app: its build packs the web's data layer with Node (npm ci first). Its screen tests wait on a real app,
# and a slow CI Mac missed a wait in a different one each run: a test that fails runs once more.
if [ "$APP" != students ]; then
  # TeacherKit's own Swift for the door, which is never committed.
  node ../scripts/door-swift.mjs
  xcodebuild test -project TeacherApp.xcodeproj -scheme TeacherApp -destination "platform=iOS Simulator,name=$NAME" \
    -derivedDataPath build -skipPackagePluginValidation -retry-tests-on-failure -test-iterations 2 -quiet "$@"
fi

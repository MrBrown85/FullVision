#!/usr/bin/env bash
# Tests what the Mac app is made of (TeacherKit, TeacherDesk) and builds it, with no simulator. npm ci first.
# It leaves the app at ios/build/mac/Build/Products/Debug/FullVision.app.
set -euo pipefail
cd "$(dirname "$0")/.."
# Swift's test library is Xcode's: the Command Line Tools alone do not have it.
case "${DEVELOPER_DIR:-$(xcode-select -p)}" in
  *Xcode*) ;;
  *) [ -d /Applications/Xcode.app ] && export DEVELOPER_DIR=/Applications/Xcode.app/Contents/Developer ;;
esac
node scripts/build-door-pack.mjs --out ios/build/door-pack
# The one class the tests' server knows (TeacherKitTests/OneClass.swift).
node --input-type=module - <<'JS'
import { writeFileSync } from 'node:fs';
import { syntheticClass } from './tests/eval-fixture.js';
const bundle = syntheticClass();
const teacher = { id: 'aaaaaaaa-0000-4000-8000-00000000000a', email: 't@example.ca' };
const answers = { bootstrap_teacher: teacher, list_teacher_courses: [bundle.gradebook.course], get_class_bundle: bundle };
writeFileSync('ios/build/door-pack/answers.json', JSON.stringify(answers));
JS
jobs=()
for package in TeacherKit TeacherDesk; do
  xcrun swift test --package-path "ios/$package" --scratch-path "ios/build/$package" --quiet &
  jobs+=($!)
done
for job in "${jobs[@]}"; do wait "$job"; done
# The app itself, signed for this Mac alone.
xcodebuild build -project ios/TeacherApp.xcodeproj -scheme TeacherMac -destination "platform=macOS" \
  -derivedDataPath ios/build/mac -quiet

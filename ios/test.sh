#!/usr/bin/env bash
# Builds the iPhone apps and runs their tests in the simulator. A name picks the simulator: bash ios/test.sh "iPhone 17"
set -euo pipefail
cd "$(dirname "$0")"
[ -d /Applications/Xcode.app ] && export DEVELOPER_DIR="${DEVELOPER_DIR:-/Applications/Xcode.app/Contents/Developer}"
NAME="${1:-iPhone 17}"
# -skipPackagePluginValidation: the contract's Swift is made by Apple's generator, a build plugin Xcode asks about once.
xcodebuild test -project StudentApp.xcodeproj -scheme StudentApp -destination "platform=iOS Simulator,name=$NAME" \
  -derivedDataPath build -skipPackagePluginValidation -quiet
# The teacher app: its build packs the web's data layer with Node (npm ci first). Not -quiet: a failed UI test's message
# (which audit finding) only shows in the full log.
xcodebuild test -project TeacherApp.xcodeproj -scheme TeacherApp -destination "platform=iOS Simulator,name=$NAME" \
  -derivedDataPath build -skipPackagePluginValidation

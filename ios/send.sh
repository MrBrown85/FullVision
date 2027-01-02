#!/usr/bin/env bash
# Builds an app for the App Store, and sends it to App Store Connect, where TestFlight has it.
#   FV_TEAM=<team id> bash ios/send.sh teacher build    makes the archive in ios/build/send/
#   FV_TEAM=<team id> bash ios/send.sh teacher send     sends that archive (Colin's yes each time)
# `student` is the other app. The team id is under Membership details at developer.apple.com/account. Never commit it.
# Signing uses the Apple Account signed in to Xcode › Settings › Accounts.
set -euo pipefail
cd "$(dirname "$0")"
case "${1:-}" in
  teacher) app=TeacherApp ;;
  student) app=StudentApp ;;
  *) echo "Which app? teacher or student" >&2; exit 2 ;;
esac
: "${FV_TEAM:?Set FV_TEAM to the Apple team id}"
out="build/send"
mkdir -p "$out"
case "${2:-}" in
  build)
    # Apple takes a build number once, and each must be higher than the last: the time does both.
    xcodebuild archive -project "$app.xcodeproj" -scheme "$app" -configuration Release \
      -destination 'generic/platform=iOS' -archivePath "$out/$app.xcarchive" \
      -skipPackagePluginValidation -allowProvisioningUpdates \
      DEVELOPMENT_TEAM="$FV_TEAM" CURRENT_PROJECT_VERSION="$(date -u +%Y%m%d.%H%M)"
    ;;
  send)
    options="$out/$app-options.plist"
    cat >"$options" <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<plist version="1.0"><dict>
  <key>method</key><string>app-store-connect</string>
  <key>destination</key><string>upload</string>
  <key>teamID</key><string>$FV_TEAM</string>
  <key>signingStyle</key><string>automatic</string>
  <key>manageAppVersionAndBuildNumber</key><false/>
  <key>uploadSymbols</key><true/>
</dict></plist>
PLIST
    xcodebuild -exportArchive -archivePath "$out/$app.xcarchive" -exportPath "$out/$app" \
      -exportOptionsPlist "$options" -allowProvisioningUpdates
    ;;
  *) echo "Do what? build or send" >&2; exit 2 ;;
esac

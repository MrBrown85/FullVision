#!/usr/bin/env bash
# Checks the apps' Swift: Apple's formatter (.swift-format) and SwiftLint (.swiftlint.yml: 400 lines a file,
# 50 a function, and SwiftLint's own rules). `bash ios/lint.sh --fix` formats the files first.
# SwiftLint is fetched once from its GitHub releases into the folder every worktree shares (.git/fv-tools), at the version
# below, and checked against its SHA-256 before it runs.
set -euo pipefail
cd "$(dirname "$0")"
# SwiftLint needs Xcode's SourceKit, which the Command Line Tools alone do not have.
case "${DEVELOPER_DIR:-$(xcode-select -p)}" in
  *Xcode*) ;;
  *) [ -d /Applications/Xcode.app ] && export DEVELOPER_DIR=/Applications/Xcode.app/Contents/Developer ;;
esac
VERSION=0.65.1
SHA256=c1e429b0599cf1b516f369a2d9ec04eaf0e436f3c12b637df8851fa52ff694d0
TOOLS=$(git rev-parse --path-format=absolute --git-common-dir)/fv-tools
TOOL=$TOOLS/swiftlint-$VERSION/swiftlint
if [ ! -x "$TOOL" ]; then
  mkdir -p "$TOOLS/swiftlint-$VERSION"
  ZIP="$TOOLS/swiftlint-$VERSION.zip"
  curl -fsSL -o "$ZIP" "https://github.com/realm/SwiftLint/releases/download/$VERSION/portable_swiftlint.zip"
  echo "$SHA256  $ZIP" | shasum -a 256 -c - >/dev/null
  unzip -oq "$ZIP" -d "$TOOLS/swiftlint-$VERSION"
  rm "$ZIP"
fi
SOURCES=(FullVisionKit/Sources TeacherKit TeacherDesk TeacherMac StudentApp StudentAppTests StudentAPI/Sources Shared FullVisionShare FullVisionWidgets TeacherApp TeacherShare TeacherAppTests TeacherAppUITests)
[ "${1:-}" = "--fix" ] && xcrun swift-format format --in-place --recursive --parallel "${SOURCES[@]}"
xcrun swift-format lint --strict --recursive --parallel "${SOURCES[@]}"
"$TOOL" lint --strict --quiet

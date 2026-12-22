#!/usr/bin/env bash
# Builds and runs the door's proof on this Mac (main.swift). npm ci first.
set -euo pipefail
cd "$(dirname "$0")/../.."
[ -d /Applications/Xcode.app ] && export DEVELOPER_DIR="${DEVELOPER_DIR:-/Applications/Xcode.app/Contents/Developer}"
OUT=ios/build/door-proof
rm -rf "$OUT"
mkdir -p "$OUT"
node --input-type=module - "$OUT" <<'JS' &
import { writeFileSync } from 'node:fs';
import { packDoorForMac } from './scripts/build-door-pack.mjs';
import { syntheticClass } from './tests/eval-fixture.js';
const out = process.argv[2];
const bundle = syntheticClass();
const teacher = { id: 'aaaaaaaa-0000-4000-8000-00000000000a', email: 't@example.ca' };
const answers = { bootstrap_teacher: teacher, list_teacher_courses: [bundle.gradebook.course], get_class_bundle: bundle };
writeFileSync(out + '/answers.json', JSON.stringify(answers));
// Under the name the engine looks for.
writeFileSync(out + '/teacher-pack.js', (await packDoorForMac()).text);
JS
PACK=$!
xcrun --sdk macosx swiftc -swift-version 5 -o "$OUT/proof" ios/DoorProof/main.swift ios/TeacherApp/Engine/*.swift
wait "$PACK"
"$OUT/proof" "$OUT"

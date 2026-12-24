#!/usr/bin/env python3
"""Stops when a simulator on this Mac holds a FullVision sign-in: the phone tests rest on nobody being signed in.

It counts the rows an app of ours keeps, by the name of their group, and reads nothing that is stored. A keychain it
cannot read stops the run too. A simulator that was never started has none, as on a fresh Mac at GitHub.
"""
import pathlib
import plistlib
import sqlite3
import sys

found, unread = [], []
for phone in sorted((pathlib.Path.home() / "Library/Developer/CoreSimulator/Devices").glob("*/")):
    if not (phone / "device.plist").exists():
        continue
    name = phone.name
    try:
        about = plistlib.loads((phone / "device.plist").read_bytes())
        name = f"{about.get('name')} ({phone.name})"
        kept = list((phone / "data/Library/Keychains").glob("keychain-2*.db"))
        if not kept and "lastBootedAt" in about:
            raise FileNotFoundError("it has been started, and its keychain is not where it should be")
        for file in kept:
            rows = sqlite3.connect(file.as_uri() + "?mode=ro", uri=True, timeout=10)
            if rows.execute("select count(*) from genp where agrp like '%fullvision%'").fetchone()[0]:
                found.append(name)
            rows.close()
    except Exception as error:
        unread.append(f"{name}: {error}")

for one in found:
    print(f"Someone is signed in to a FullVision app on the simulator {one}.", file=sys.stderr)
for one in unread:
    print(f"Can't tell whether anyone is signed in on the simulator {one}", file=sys.stderr)
if found or unread:
    print("No phone test runs until that is cleared. Ask Colin first: the sign-in may be his own.", file=sys.stderr)
    sys.exit(3)

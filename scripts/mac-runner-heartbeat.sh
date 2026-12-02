#!/bin/bash
# Tells CI the owner's Mac is awake: saves the time (Unix seconds) in the
# repository variable FV_MAC_SEEN. The CI job `where` sends the unit shards to
# the Mac only while this is under 150 seconds old. Run it every minute
# (launchd). Does nothing else and exits quietly on any error.
gh variable set FV_MAC_SEEN --repo MrBrown85/FullVision --body "$(date +%s)" >/dev/null 2>&1 || true
exit 0

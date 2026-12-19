#!/usr/bin/env bash
# Starts Nexu in demo mode, for recording: three sessions of scripted work
# (crates/nex-demo) on a server of its own, so your real sessions, paths and
# host name stay out of the picture. Quitting Nexu ends the demo's programs.
#
#   scripts/demo.sh
set -euo pipefail
root="$(cd "$(dirname "$0")/.." && pwd)"
(cd "$root/crates/nex-demo" && cargo build --release --quiet)
player="$root/crates/nex-demo/target/release/nex-demo"
[ -f "$player.exe" ] && player="$player.exe"
home="$(mktemp -d "${TMPDIR:-/tmp}/nexu-demo.XXXXXX")"
trap 'rm -rf "$home"' EXIT
cd "$root"
NEXU_DEMO="$player" NEXU_HOME="$home" NEXU_NO_DAEMON=1 nsh run "$@"

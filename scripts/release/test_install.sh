#!/usr/bin/env bash
# Local isolation tests for install.sh: install/uninstall, Nex coexistence,
# product ownership refusals and failed-upgrade preservation. Uses a fake curl
# and fixtures so no network or real release is touched.

set -euo pipefail

repo="$(cd "$(dirname "$0")/../.." && pwd)"
root="$(mktemp -d "${TMPDIR:-/tmp}/nexu-install-test.XXXXXXXX")"
trap 'rm -rf "$root"' EXIT

fail() { printf 'FAIL: %s\n' "$*" >&2; exit 1; }
assert_file() { [ -f "$1" ] || fail "missing file $1"; }
assert_no_file() { if [ -e "$1" ] || [ -L "$1" ]; then fail "unexpected file $1"; fi; }
assert_text() { grep -q -- "$2" "$1" || fail "expected $2 in $1"; }
assert_no_text() { ! grep -q -- "$2" "$1" || fail "unexpected $2 in $1"; }
assert_link() {
  [ -L "$1" ] || fail "expected symlink $1"
  [ "$(readlink "$1")" = "$2" ] || fail "expected link $1 -> $2, got $(readlink "$1")"
}

mkdir -p "$root/bin"
cat > "$root/bin/curl" <<'EOF'
#!/bin/sh
out=""
writeout=""
url=""
while [ "$#" -gt 0 ]; do
  case "$1" in
    --output) out="$2"; shift 2 ;;
    --write-out) writeout="$2"; shift 2 ;;
    --proto|--tlsv1.2|--fail|--silent|--show-error|--location) shift ;;
    https://*) url="$1"; shift ;;
    *) shift ;;
  esac
done
case "$url" in
  */releases/latest)
    printf '%s\n' "https://github.com/4fuu/nexu/releases/tag/v${FAKE_LATEST_VERSION:?}"
    ;;
  */releases/download/v*/*)
    rest="${url#*/releases/download/v}"
    version="${rest%%/*}"
    name="${rest#*/}"
    src="${FAKE_RELEASES_DIR:?}/$version/$name"
    if [ ! -f "$src" ]; then
      printf 'curl: (22) fixture missing: %s\n' "$src" >&2
      exit 22
    fi
    [ "$out" = /dev/null ] || cp "$src" "$out"
    [ -z "$writeout" ] || printf '%s\n' "$url"
    ;;
  *)
    printf 'curl: (22) unexpected URL: %s\n' "$url" >&2
    exit 22
    ;;
esac
EOF
chmod +x "$root/bin/curl"
cat > "$root/bin/omarchy-default-terminal" <<'EOF'
#!/bin/sh
printf '%s\n' com.4fuu.nexu.desktop
EOF
chmod +x "$root/bin/omarchy-default-terminal"
real_mv="$(command -v mv)"
mkdir -p "$root/bin-mv"
cat > "$root/bin-mv/mv" <<EOF
#!/bin/sh
src="\${1:-}"
dst="\${2:-}"
if [ "\$dst" = "\${NEXU_TEST_FAIL_APP:-}" ]; then
  parent="\${src%/*}"
  case "\${parent##*/}" in
    .nexu-install.*) [ "\${NEXU_TEST_FAIL_NEW:-0}" = 1 ] && exit 1 ;;
    .nexu-previous.*) [ "\${NEXU_TEST_FAIL_RESTORE:-0}" = 1 ] && exit 1 ;;
  esac
fi
exec "$real_mv" "\$@"
EOF
chmod +x "$root/bin-mv/mv"

releases="$root/releases"
fixtures="$root/fixtures"
mkdir -p "$releases" "$fixtures"

make_fixture() {
  version="$1"
  dir="$fixtures/$version"
  linux="$dir/linux/Nexu"
  mkdir -p "$linux/nsh"
  cat > "$linux/Nexu" <<'EOF'
#!/bin/sh
exit 0
EOF
  cat > "$linux/nexud" <<'EOF'
#!/bin/sh
if [ "${NEXU_TEST_SERVER_RUNNING:-0}" = 1 ] && [ "${1:-}" = --status ]; then
  printf 'running\n'
  exit 0
fi
exit 1
EOF
  chmod +x "$linux/Nexu" "$linux/nexud"
  printf '{"name":"Nexu","id":"com.4fuu.nexu","version":"%s","appearance":"system"}\n' "$version" > "$linux/nsh/app.json"
  cat > "$linux/com.4fuu.nexu.desktop" <<'EOF'
[Desktop Entry]
Type=Application
Name=Nexu
Exec=Nexu
Icon=com.4fuu.nexu
StartupWMClass=com.4fuu.nexu
Terminal=false
Categories=Utility;
EOF
  printf 'png-%s' "$version" > "$linux/com.4fuu.nexu.png"

  mac="$dir/mac/Nexu.app"
  mkdir -p "$mac/Contents/MacOS"
  cat > "$mac/Contents/MacOS/Nexu" <<'EOF'
#!/bin/sh
exit 0
EOF
  cp "$linux/nexud" "$mac/Contents/MacOS/nexud"
  chmod +x "$mac/Contents/MacOS/Nexu" "$mac/Contents/MacOS/nexud"
  cat > "$mac/Contents/Info.plist" <<EOF
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
<key>CFBundleIdentifier</key><string>com.4fuu.nexu</string>
<key>CFBundleShortVersionString</key><string>$version</string>
</dict></plist>
EOF
  mkdir -p "$releases/$version"
  tar -czf "$releases/$version/nexu-linux-x86_64.tar.gz" -C "$dir/linux" Nexu
  tar -czf "$releases/$version/nexu-macos-aarch64.tar.gz" -C "$dir/mac" Nexu.app
  sha256sum "$releases/$version/nexu-linux-x86_64.tar.gz" "$releases/$version/nexu-macos-aarch64.tar.gz" \
    | awk '{ name=$2; sub(/^.*\//, "", name); print $1 "  " name }' > "$releases/$version/SHA256SUMS"
}

v1=2026.1219.1
v2=2026.1220.1
v3=2026.1220.2
v4=2026.1220.3
make_fixture "$v1"
make_fixture "$v2"
make_fixture "$v3"
make_fixture "$v4"
export FAKE_RELEASES_DIR="$releases"
export FAKE_LATEST_VERSION="$v1"

run_install() {
  home="$1"; shift
  data="$1"; shift
  config="$1"; shift
  HOME="$home" XDG_DATA_HOME="$data" XDG_CONFIG_HOME="$config" \
    PATH="$root/bin:$PATH" sh "$repo/install.sh" "$@"
}

# --- 1. Install, desktop integration, Omarchy block, uninstall -------------
home1="$root/home1"; data1="$root/data1"; config1="$root/config1"
mkdir -p "$home1" "$data1" "$config1"
run_install "$home1" "$data1" "$config1" --version "v$v1" > "$root/install1.log"
assert_file "$data1/Nexu/Nexu"
assert_file "$data1/Nexu/nexud"
assert_link "$home1/.local/bin/nexu" "$data1/Nexu/Nexu"
assert_file "$data1/applications/com.4fuu.nexu.desktop"
assert_text "$data1/applications/com.4fuu.nexu.desktop" "Exec=\"$data1/Nexu/Nexu\""
assert_file "$data1/icons/hicolor/512x512/apps/com.4fuu.nexu.png"
menu1="$config1/omarchy/extensions/omarchy-menu.jsonc"
assert_text "$menu1" "nexu managed block"
assert_text "$menu1" "com.4fuu.nexu.desktop"
assert_no_file "$data1/Nex"
assert_no_file "$data1/Nexu/.nexu-install"
[ -z "$(find "$data1" -maxdepth 1 -name '.nexu-install.*' -print -quit)" ] || fail "left a staging directory"
[ -z "$(find "$data1" -maxdepth 1 -name '.nexu-previous.*' -print -quit)" ] || fail "left a previous-version backup after success"

HOME="$home1" XDG_DATA_HOME="$data1" XDG_CONFIG_HOME="$config1" PATH="$root/bin:$PATH" \
  sh "$repo/install.sh" --uninstall > "$root/uninstall1.log"
assert_no_file "$data1/Nexu"
assert_no_file "$home1/.local/bin/nexu"
assert_no_file "$data1/applications/com.4fuu.nexu.desktop"
assert_no_file "$data1/icons/hicolor/512x512/apps/com.4fuu.nexu.png"
assert_no_text "$menu1" "nexu managed block"

# --- 2. Coexistence with Nex, product refusals, uninstall ownership --------
home2="$root/home2"; data2="$root/data2"; config2="$root/config2"
mkdir -p "$home2/.local/bin" "$data2/Nex/nsh" "$data2/applications" \
  "$data2/icons/hicolor/512x512/apps" "$config2/omarchy/extensions"
printf 'nex-app\n' > "$data2/Nex/Nex"
printf 'nex-server\n' > "$data2/Nex/nexd"
printf '{"name":"Nex","id":"com.huacnlee.nex","version":"0.3.0"}\n' > "$data2/Nex/nsh/app.json"
printf 'nex-desktop\n' > "$data2/applications/com.huacnlee.nex.desktop"
printf 'nex-icon\n' > "$data2/icons/hicolor/512x512/apps/com.huacnlee.nex.png"
chmod +x "$data2/Nex/Nex"
ln -s "$data2/Nex/Nex" "$home2/.local/bin/nex"
menu2="$config2/omarchy/extensions/omarchy-menu.jsonc"
cat > "$menu2" <<'EOF'
{
  // >>> nex managed block, do not edit by hand
  "setup.default.terminal.nex": {"icon":"x","label":"Nex","checked":"[[ \"$(omarchy-default-terminal)\" == com.huacnlee.nex.desktop ]]"},
  // <<< nex managed block
}
EOF
cp "$menu2" "$root/menu2.orig"
cp "$data2/Nex/Nex" "$root/nex-exe.orig"
cp "$data2/applications/com.huacnlee.nex.desktop" "$root/nex-desktop.orig"
cp "$data2/icons/hicolor/512x512/apps/com.huacnlee.nex.png" "$root/nex-icon.orig"

run_install "$home2" "$data2" "$config2" --version "$v1" > "$root/install2.log"
assert_file "$data2/Nexu/Nexu"
assert_link "$home2/.local/bin/nexu" "$data2/Nexu/Nexu"
assert_link "$home2/.local/bin/nex" "$data2/Nex/Nex"
assert_file "$data2/applications/com.huacnlee.nex.desktop"
assert_text "$menu2" "nex managed block"
assert_text "$menu2" "nexu managed block"
assert_text "$menu2" "com.huacnlee.nex.desktop"
assert_text "$menu2" "com.4fuu.nexu.desktop"

if run_install "$home2" "$data2" "$config2" --version "$v1" --dir "$data2/Nex" > "$root/refuse-nexpath.log" 2>&1; then
  fail "installing into an explicit Nex path should fail"
fi
assert_text "$root/refuse-nexpath.log" "Refusing to use the Nex path"
printf 'sentinel\n' > "$data2/Nex/keep"
HOME="$home2" XDG_DATA_HOME="$data2" XDG_CONFIG_HOME="$config2" \
  NEXU_INSTALL_DIR="$data2/Nex" PATH="$root/bin:$PATH" sh "$repo/install.sh" --version "$v1" \
  > "$root/refuse-nexendir.log" 2>&1 && fail "NEXU_INSTALL_DIR=Nex must fail"
assert_text "$root/refuse-nexendir.log" "Refusing to use the Nex path"
rm -f "$data2/Nex/keep"

# An existing directory named Nexu that actually holds Nex is refused.
mv "$data2/Nexu" "$root/Nexu.saved"
mkdir -p "$data2/Nexu/nsh"
printf 'nex\n' > "$data2/Nexu/Nex"
printf 'nex\n' > "$data2/Nexu/nexd"
printf '{"id":"com.huacnlee.nex"}\n' > "$data2/Nexu/nsh/app.json"
if run_install "$home2" "$data2" "$config2" --version "$v1" > "$root/refuse-nexapp.log" 2>&1; then
  fail "replacing a Nex directory should fail"
fi
assert_text "$root/refuse-nexapp.log" "Refusing to replace Nex"
[ -f "$data2/Nexu/Nex" ] || fail "Nex directory was modified"
# An unknown directory named Nexu is refused too.
rm -rf "$data2/Nexu"; mkdir -p "$data2/Nexu"; printf 'other\n' > "$data2/Nexu/file"
if run_install "$home2" "$data2" "$config2" --version "$v1" > "$root/refuse-unknown.log" 2>&1; then
  fail "replacing an unknown Nexu directory should fail"
fi
assert_text "$root/refuse-unknown.log" "is not Nexu; nothing was replaced"
[ -f "$data2/Nexu/file" ] || fail "unknown directory was modified"
rm -rf "$data2/Nexu"
mv "$root/Nexu.saved" "$data2/Nexu"

# Uninstall refuses while Nexu's server reports running, then removes only Nexu.
if HOME="$home2" XDG_DATA_HOME="$data2" XDG_CONFIG_HOME="$config2" PATH="$root/bin:$PATH" \
  NEXU_TEST_SERVER_RUNNING=1 sh "$repo/install.sh" --uninstall > "$root/uninstall-running.log" 2>&1; then
  fail "uninstall should fail while the server reports running"
fi
assert_text "$root/uninstall-running.log" "Programs may still be running in Nexu"
assert_file "$data2/Nexu/Nexu"
HOME="$home2" XDG_DATA_HOME="$data2" XDG_CONFIG_HOME="$config2" PATH="$root/bin:$PATH" \
  sh "$repo/install.sh" --uninstall > "$root/uninstall2.log"
assert_no_file "$data2/Nexu"
assert_no_file "$home2/.local/bin/nexu"
assert_file "$data2/Nex/Nex"
assert_link "$home2/.local/bin/nex" "$data2/Nex/Nex"
cmp -s "$data2/Nex/Nex" "$root/nex-exe.orig" || fail "Nex executable changed"
cmp -s "$data2/applications/com.huacnlee.nex.desktop" "$root/nex-desktop.orig" || fail "Nex desktop changed"
cmp -s "$data2/icons/hicolor/512x512/apps/com.huacnlee.nex.png" "$root/nex-icon.orig" || fail "Nex icon changed"
cmp -s "$menu2" "$root/menu2.orig" || fail "Omarchy menu changed outside Nexu's block"
assert_text "$menu2" "nex managed block"

# --- 3. Failed upgrades leave the installed app intact ----------------------
home3="$root/home3"; data3="$root/data3"; config3="$root/config3"
mkdir -p "$home3" "$data3" "$config3"
run_install "$home3" "$data3" "$config3" --version "$v1" > "$root/install3.log"
printf 'keep-v1\n' > "$data3/Nexu/sentinel"
v1sum="$(sha256sum "$releases/$v1/nexu-linux-x86_64.tar.gz" | awk '{print $1}')"

# Wrong checksum.
cp "$releases/$v2/SHA256SUMS" "$root/v2sums.orig"
printf '%064d  nexu-linux-x86_64.tar.gz\n' 0 > "$releases/$v2/SHA256SUMS"
if run_install "$home3" "$data3" "$config3" --version "$v2" > "$root/badsum.log" 2>&1; then
  fail "checksum mismatch should fail"
fi
assert_text "$root/badsum.log" "Checksum verification failed"
assert_file "$data3/Nexu/sentinel"
assert_text "$data3/Nexu/nsh/app.json" "$v1"
cp "$root/v2sums.orig" "$releases/$v2/SHA256SUMS"

# Missing required file.
cp "$releases/$v3/nexu-linux-x86_64.tar.gz" "$root/v3.tar.orig"
rm -f "$fixtures/$v3/linux/Nexu/nexud"
tar -czf "$releases/$v3/nexu-linux-x86_64.tar.gz" -C "$fixtures/$v3/linux" Nexu
sha256sum "$releases/$v3/nexu-linux-x86_64.tar.gz" | awk '{print $1 "  nexu-linux-x86_64.tar.gz"}' > "$releases/$v3/SHA256SUMS"
if run_install "$home3" "$data3" "$config3" --version "$v3" > "$root/missing.log" 2>&1; then
  fail "archive missing nexud should fail"
fi
assert_text "$root/missing.log" "missing nexud"
assert_file "$data3/Nexu/sentinel"
assert_text "$data3/Nexu/nsh/app.json" "$v1"
cp "$root/v3.tar.orig" "$releases/$v3/nexu-linux-x86_64.tar.gz"
sha256sum "$releases/$v3/nexu-linux-x86_64.tar.gz" | awk '{print $1 "  nexu-linux-x86_64.tar.gz"}' > "$releases/$v3/SHA256SUMS"

# Wrong product id in archive.
cp "$fixtures/$v4/linux/Nexu/nsh/app.json" "$root/v4app.orig"
printf '{"name":"Nex","id":"com.huacnlee.nex","version":"%s"}\n' "$v4" > "$fixtures/$v4/linux/Nexu/nsh/app.json"
tar -czf "$releases/$v4/nexu-linux-x86_64.tar.gz" -C "$fixtures/$v4/linux" Nexu
sha256sum "$releases/$v4/nexu-linux-x86_64.tar.gz" | awk '{print $1 "  nexu-linux-x86_64.tar.gz"}' > "$releases/$v4/SHA256SUMS"
if run_install "$home3" "$data3" "$config3" --version "$v4" > "$root/wrongid.log" 2>&1; then
  fail "archive of another app should fail"
fi
assert_text "$root/wrongid.log" "does not contain Nexu"
assert_file "$data3/Nexu/sentinel"
assert_text "$data3/Nexu/nsh/app.json" "$v1"
cp "$root/v4app.orig" "$fixtures/$v4/linux/Nexu/nsh/app.json"
[ "$(sha256sum "$releases/$v1/nexu-linux-x86_64.tar.gz" | awk '{print $1}')" = "$v1sum" ] || fail "fixture v1 changed"
[ -z "$(find "$data3" -maxdepth 1 -name '.nexu-install.*' -print -quit)" ] || fail "left a staging directory after failures"

# New move fails, restore succeeds: the installed version returns in place.
home6="$root/home6"; data6="$root/data6"; config6="$root/config6"
mkdir -p "$home6" "$data6" "$config6"
run_install "$home6" "$data6" "$config6" --version "$v1" > "$root/install6.log"
printf 'keep-v1\n' > "$data6/Nexu/sentinel"
if env HOME="$home6" XDG_DATA_HOME="$data6" XDG_CONFIG_HOME="$config6" \
  NEXU_TEST_FAIL_APP="$data6/Nexu" NEXU_TEST_FAIL_NEW=1 \
  PATH="$root/bin-mv:$root/bin:$PATH" sh "$repo/install.sh" --version "$v2" > "$root/rollback-ok.log" 2>&1; then
  fail "moving the new version into place should have failed"
fi
assert_text "$root/rollback-ok.log" "previous version was kept"
assert_file "$data6/Nexu/sentinel"
assert_text "$data6/Nexu/nsh/app.json" "$v1"
[ -z "$(find "$data6" -maxdepth 1 -name '.nexu-previous.*' -print -quit)" ] || fail "backup stayed after successful restore"
[ -z "$(find "$data6" -maxdepth 1 -name '.nexu-install.*' -print -quit)" ] || fail "staging stayed after successful restore"

# New move and restoring the previous version both fail: keep the old app and
# report its real, usable backup path (outside the cleanup staging directory).
home7="$root/home7"; data7="$root/data7"; config7="$root/config7"
mkdir -p "$home7" "$data7" "$config7"
run_install "$home7" "$data7" "$config7" --version "$v1" > "$root/install7.log"
printf 'keep-v1\n' > "$data7/Nexu/sentinel"
if env HOME="$home7" XDG_DATA_HOME="$data7" XDG_CONFIG_HOME="$config7" \
  NEXU_TEST_FAIL_APP="$data7/Nexu" NEXU_TEST_FAIL_NEW=1 NEXU_TEST_FAIL_RESTORE=1 \
  PATH="$root/bin-mv:$root/bin:$PATH" sh "$repo/install.sh" --version "$v2" > "$root/rollback-fail.log" 2>&1; then
  fail "double move failure should exit nonzero"
fi
assert_text "$root/rollback-fail.log" "Could not restore the previous version; it is at "
reported="$(sed -n 's/^Nexu: Could not restore the previous version; it is at //p' "$root/rollback-fail.log" | tail -n 1)"
[ -n "$reported" ] || fail "missing the preserved previous-version path"
case "$reported" in
  "$data7"/.nexu-previous.*/Nexu) ;;
  *) fail "reported backup path should be outside staging: $reported" ;;
esac
assert_file "$reported/sentinel"
assert_text "$reported/nsh/app.json" "$v1"
[ -x "$reported/Nexu" ] || fail "reported backup app is not executable"
"$reported/Nexu" || fail "reported backup app cannot be run"
assert_no_file "$data7/Nexu"
[ -z "$(find "$data7" -maxdepth 1 -name '.nexu-install.*' -print -quit)" ] || fail "staging stayed after double failure"

# --- 4. Latest resolution, strict version check and macOS layout -----------
home4="$root/home4"; data4="$root/data4"; config4="$root/config4"
mkdir -p "$home4" "$data4" "$config4"
run_install "$home4" "$data4" "$config4" > "$root/latest.log"
assert_file "$data4/Nexu/Nexu"
if run_install "$home4" "$data4" "$config4" --version v0.3.0 > "$root/badver.log" 2>&1; then
  fail "old semver version should fail"
fi
assert_text "$root/badver.log" "Version must be a Nexu release version"

mkdir -p "$root/bin-mac"
cp "$root/bin/curl" "$root/bin-mac/curl"
cat > "$root/bin-mac/uname" <<'EOF'
#!/bin/sh
if [ "${1:-}" = -s ]; then echo Darwin; else echo arm64; fi
EOF
chmod +x "$root/bin-mac/uname"
home5="$root/home5"; data5="$root/data5"; config5="$root/config5"
mkdir -p "$home5" "$data5" "$config5"
HOME="$home5" XDG_DATA_HOME="$data5" XDG_CONFIG_HOME="$config5" PATH="$root/bin-mac:$PATH" \
  sh "$repo/install.sh" --version "$v1" > "$root/install-mac.log"
assert_file "$home5/Applications/Nexu.app/Contents/MacOS/Nexu"
assert_file "$home5/Applications/Nexu.app/Contents/MacOS/nexud"
assert_no_file "$data5/applications/com.4fuu.nexu.desktop"
HOME="$home5" XDG_DATA_HOME="$data5" XDG_CONFIG_HOME="$config5" PATH="$root/bin-mac:$PATH" \
  sh "$repo/install.sh" --uninstall > "$root/uninstall-mac.log"
assert_no_file "$home5/Applications/Nexu.app"

# macOS double move failure also preserves the old app at the reported path.
home8="$root/home8"; data8="$root/data8"; config8="$root/config8"
mkdir -p "$home8" "$data8" "$config8"
HOME="$home8" XDG_DATA_HOME="$data8" XDG_CONFIG_HOME="$config8" PATH="$root/bin-mac:$PATH" \
  sh "$repo/install.sh" --version "$v1" > "$root/install-mac8.log"
printf 'keep-mac\n' > "$home8/Applications/Nexu.app/Contents/MacOS/sentinel"
if HOME="$home8" XDG_DATA_HOME="$data8" XDG_CONFIG_HOME="$config8" \
  NEXU_TEST_FAIL_APP="$home8/Applications/Nexu.app" NEXU_TEST_FAIL_NEW=1 NEXU_TEST_FAIL_RESTORE=1 \
  PATH="$root/bin-mv:$root/bin-mac:$PATH" sh "$repo/install.sh" --version "$v2" > "$root/rollback-mac-fail.log" 2>&1; then
  fail "macOS double move failure should exit nonzero"
fi
assert_text "$root/rollback-mac-fail.log" "Could not restore the previous version; it is at "
reported="$(sed -n 's/^Nexu: Could not restore the previous version; it is at //p' "$root/rollback-mac-fail.log" | tail -n 1)"
case "$reported" in
  "$home8"/Applications/.nexu-previous.*/Nexu.app) ;;
  *) fail "reported macOS backup path should be outside staging: $reported" ;;
esac
assert_file "$reported/Contents/MacOS/Nexu"
assert_file "$reported/Contents/MacOS/sentinel"
assert_no_file "$home8/Applications/Nexu.app"

printf 'install.sh isolation tests passed\n'

#!/bin/sh
# Install the published Nexu app for the current user, on macOS or Linux. No sudo required.
#   curl -fsSL https://raw.githubusercontent.com/4fuu/nexu/main/install.sh | sh
set -eu

version="${NEXU_VERSION:-latest}"
destination="${NEXU_INSTALL_DIR:-}"
uninstall=0
usage() {
  printf '%s\n' 'Usage: install.sh [--version VERSION] [--dir DIRECTORY] [--uninstall]' \
    'Defaults: the latest release, in ~/Applications on macOS and ~/.local/share on Linux.'
}
while [ "$#" -gt 0 ]; do
  case "$1" in
    --version|--dir)
      [ "$#" -ge 2 ] || { usage >&2; exit 2; }
      if [ "$1" = --version ]; then version="$2"; else destination="$2"; fi
      shift 2 ;;
    --uninstall) uninstall=1; shift ;;
    -h|--help) usage; exit 0 ;;
    *) usage >&2; exit 2 ;;
  esac
done
die() { printf 'Nexu: %s\n' "$*" >&2; exit 1; }
repo=https://github.com/4fuu/nexu
data="${XDG_DATA_HOME:-$HOME/.local/share}"
# `top` is the archive's one top-level directory, and what is installed.
case "$(uname -s):$(uname -m)" in
  Darwin:arm64|Darwin:aarch64)
    system=macOS asset=nexu-macos-aarch64.tar.gz top=Nexu.app
    files='Contents/MacOS/Nexu Contents/MacOS/nexud Contents/Info.plist' server=Contents/MacOS/nexud
    destination="${destination:-$HOME/Applications}" ;;
  Darwin:*) die 'macOS releases are for Apple silicon only.' ;;
  Linux:x86_64|Linux:amd64)
    system=Linux asset=nexu-linux-x86_64.tar.gz top=Nexu
    files='Nexu nexud com.4fuu.nexu.desktop com.4fuu.nexu.png' server=nexud
    destination="${destination:-$data}" ;;
  Linux:*) die 'Linux releases are for x86_64 only.' ;;
  *) die 'Use install.ps1 on Windows. This script installs Nexu on macOS and Linux.' ;;
esac

while [ "$destination" != / ] && [ "${destination%/}" != "$destination" ]; do
  destination="${destination%/}"
done
destination_lower="$(printf '%s' "$destination" | tr '[:upper:]' '[:lower:]')"
case "${destination_lower##*/}" in
  nex|nex.app) die "Refusing to use the Nex path $destination for Nexu." ;;
esac
case "$destination" in
  "$HOME/Applications/Nex.app"|"$data/Nex") die "Refusing to use the Nex path $destination for Nexu." ;;
esac

app="$destination/$top"
command="$HOME/.local/bin/nexu"
entry="$data/applications/com.4fuu.nexu.desktop"
icon="$data/icons/hicolor/512x512/apps/com.4fuu.nexu.png"
# Omarchy's menu: Setup > Defaults > Terminal lists Nexu from this block.
omarchy_menu="${XDG_CONFIG_HOME:-$HOME/.config}/omarchy/extensions/omarchy-menu.jsonc"
omarchy_begin='  // >>> nexu managed block, do not edit by hand'
omarchy_end='  // <<< nexu managed block'

# Whether a directory is a Nexu installation (for overwrite, rollback and uninstall).
is_nexu_app() {
  dir="$1"
  if [ "$system" = macOS ]; then
    [ -f "$dir/Contents/MacOS/Nexu" ] && [ -f "$dir/Contents/MacOS/nexud" ] &&
      grep -q 'com\.4fuu\.nexu' "$dir/Contents/Info.plist" 2>/dev/null
  else
    [ -f "$dir/Nexu" ] && [ -f "$dir/nexud" ] &&
      grep -q 'com\.4fuu\.nexu' "$dir/nsh/app.json" 2>/dev/null
  fi
}

# Whether a directory is the upstream Nex app, which Nexu must never replace.
is_nex_app() {
  dir="$1"
  if [ "$system" = macOS ]; then
    [ -f "$dir/Contents/MacOS/Nex" ] || [ -f "$dir/Contents/MacOS/nexd" ] ||
      { [ -f "$dir/Contents/Info.plist" ] && grep -q 'com\.huacnlee\.nex' "$dir/Contents/Info.plist" 2>/dev/null; }
  else
    [ -f "$dir/Nex" ] || [ -f "$dir/nexd" ] || [ -f "$dir/com.huacnlee.nex.desktop" ] ||
      { [ -f "$dir/nsh/app.json" ] && grep -q 'com\.huacnlee\.nex' "$dir/nsh/app.json" 2>/dev/null; }
  fi
}

# Drops the Nexu block from the Omarchy menu file, leaving Nex's and the rest intact.
omarchy_menu_drop() {
  [ -f "$omarchy_menu" ] || return 0
  NEXU_B="$omarchy_begin" NEXU_E="$omarchy_end" awk '$0 == ENVIRON["NEXU_B"] { skip = 1 } !skip { print } $0 == ENVIRON["NEXU_E"] { skip = 0 }' \
    "$omarchy_menu" > "$omarchy_menu.nexu" && mv "$omarchy_menu.nexu" "$omarchy_menu"
}

# Adds Nexu to Omarchy's Default Terminal choices. Picking it writes
# xdg-terminals.list, as Omarchy does for its own terminals.
omarchy_menu_add() {
  command -v omarchy-default-terminal >/dev/null || return 0
  mkdir -p "${omarchy_menu%/*}"
  [ -s "$omarchy_menu" ] || printf '{\n}\n' > "$omarchy_menu"
  omarchy_menu_drop
  # shellcheck disable=SC2016
  row='  "setup.default.terminal.nexu": {"icon":"","label":"Nexu","checked":"[[ \"$(omarchy-default-terminal)\" == com.4fuu.nexu.desktop ]]","action":"printf %s\\\\n \"# Terminal emulator preference order for xdg-terminal-exec\" com.4fuu.nexu.desktop > ~/.config/xdg-terminals.list && omarchy-notification-send -g  \"$(omarchy-i18n default.terminalSet Nexu)\""},'
  # Before the file's last closing brace; the menu reads trailing commas.
  # ENVIRON, not -v: awk would read the row's backslashes as escapes.
  NEXU_B="$omarchy_begin" NEXU_R="$row" NEXU_E="$omarchy_end" awk '
    { lines[NR] = $0 } /^[[:space:]]*}[[:space:]]*$/ { last = NR }
    END { for (i = 1; i <= NR; i++) { if (i == last) { print ENVIRON["NEXU_B"]; print ENVIRON["NEXU_R"]; print ENVIRON["NEXU_E"] } print lines[i] } }' \
    "$omarchy_menu" > "$omarchy_menu.nexu" && mv "$omarchy_menu.nexu" "$omarchy_menu"
}

if [ "$uninstall" = 1 ]; then
  if [ ! -e "$app" ] && [ ! -L "$app" ]; then die "Nexu is not installed in $destination."; fi
  if is_nex_app "$app"; then die "Refusing to remove Nex at $app."; fi
  if ! is_nexu_app "$app"; then die "$app does not hold Nexu."; fi
  # Sessions outlive the window in a server inside the app: never end them unasked.
  if [ -x "$app/$server" ] && "$app/$server" --status >/dev/null 2>&1; then
    die "Programs may still be running in Nexu. End them with \"$app/$server\" --stop, then run this again."
  fi
  if [ "$system" = Linux ]; then
    if [ -L "$command" ] && [ "$(readlink "$command" 2>/dev/null)" = "$app/Nexu" ]; then rm -f "$command"; fi
    rm -f "$entry" "$icon"
    omarchy_menu_drop
  fi
  rm -rf "$app"
  printf 'Removed %s. Settings were kept.\n' "$app"
  exit 0
fi

for tool in curl tar awk; do command -v "$tool" >/dev/null || die "Required command missing: $tool"; done
download() { curl --proto '=https' --tlsv1.2 --fail --silent --show-error --location "$@"; }
digest() { if command -v sha256sum >/dev/null; then sha256sum "$1"; else shasum -a 256 "$1"; fi; }
if [ "$version" = latest ]; then
  release_url="$(download --output /dev/null --write-out '%{url_effective}' "$repo/releases/latest")" \
    || die 'Could not reach GitHub to find the latest release.'
  version="${release_url##*/}"
  [ "$version" != releases ] || die "Could not find a release. See $repo/releases."
fi
version="${version#v}"
printf '%s' "$version" | awk '
  BEGIN { ok = 0 }
  /^[0-9][0-9][0-9][0-9]\.([1-9](0[1-9]|[12][0-9]|3[01])|1[0-2](0[1-9]|[12][0-9]|3[01]))\.([1-9]|[1-9][0-9])$/ { ok = 1 }
  END { exit !ok }
' || die 'Version must be a Nexu release version such as 2026.1219.1 or v2026.1219.1.'

if [ -e "$app" ] || [ -L "$app" ]; then
  if is_nex_app "$app"; then die "Refusing to replace Nex at $app. Nexu installs beside Nex."; fi
  if ! is_nexu_app "$app"; then die "$app is not Nexu; nothing was replaced."; fi
fi
if [ -L "$command" ]; then
  current_command="$(readlink "$command" 2>/dev/null || true)"
  case "$current_command" in
    */Nex|*/Nex.app/*|*/Nex/*) die "Refusing to replace $command, which points at Nex." ;;
  esac
fi

base="$repo/releases/download/v$version"
work="$(mktemp -d "${TMPDIR:-/tmp}/nexu-install.XXXXXXXX")"
trap 'rm -rf "$work"' 0
printf 'Downloading Nexu %s for %s...\n' "$version" "$system"
download "$base/$asset" --output "$work/$asset" || die "Could not download $asset $version."
download "$base/SHA256SUMS" --output "$work/SHA256SUMS" || die "Could not download the checksums of $version."
expected="$(awk -v name="$asset" '$2 == name || $2 == "*" name { print $1 }' "$work/SHA256SUMS")"
[ "${#expected}" -eq 64 ] || die "Missing or invalid checksum for $asset"
case "$expected" in *[!a-fA-F0-9]*) die "Missing or invalid checksum for $asset" ;; esac
actual="$(digest "$work/$asset")"
[ "${actual%% *}" = "$expected" ] || die 'Checksum verification failed; nothing was installed.'

# Only files inside the app's one top-level directory.
tar -tzf "$work/$asset" > "$work/entries"
if ! awk -v top="$top" '!($0 == top || index($0, top "/") == 1) || /(^|\/)\.\.(\/|$)/ {bad=1} END {exit bad}' "$work/entries"; then
  die 'Release archive contains an unsafe path.'
fi

mkdir -p "$destination"
# Unpack beside the app, so putting it in place is a rename.
staging="$(mktemp -d "$destination/.nexu-install.XXXXXXXX")"
trap 'rm -rf "$work" "${staging:-}"' 0
tar -xzf "$work/$asset" -C "$staging"
for file in $files; do
  [ -f "$staging/$top/$file" ] || die "Release archive is missing $file."
done
is_nexu_app "$staging/$top" || die "Release archive does not contain Nexu; nothing was installed."
# Replace the app as a unit; put the previous version back if that fails.
# Keep the backup outside staging so cleanup never deletes the old app.
# A running server keeps the files it opened, so its programs carry on.
backup=""
previous=""
had_previous=0
if [ -e "$app" ] || [ -L "$app" ]; then
  backup="$(mktemp -d "$destination/.nexu-previous.XXXXXXXX")" \
    || die 'Could not create a place for the previous version; nothing was replaced.'
  previous="$backup/$top"
  if ! mv "$app" "$previous"; then
    rmdir "$backup" 2>/dev/null || true
    die 'Could not move the previous version aside; nothing was replaced.'
  fi
  had_previous=1
fi
if ! mv "$staging/$top" "$app" || ! is_nexu_app "$app"; then
  if [ "$had_previous" = 1 ]; then
    rm -rf "$app" 2>/dev/null || true
    if [ ! -e "$app" ] && [ ! -L "$app" ] && mv "$previous" "$app" && is_nexu_app "$app"; then
      rm -rf "$backup" 2>/dev/null || true
      die 'Could not replace the installed app; the previous version was kept.'
    fi
    if [ -e "$previous" ] || [ -L "$previous" ]; then
      die "Could not restore the previous version; it is at $previous"
    fi
    die 'Could not restore the previous version; the previous app is left where it could be moved.'
  fi
  die 'Could not install Nexu; nothing was left in its place.'
fi
if [ "$had_previous" = 1 ]; then
  rm -rf "$backup" 2>/dev/null || true
fi

if [ "$system" = macOS ]; then
  printf 'Installed %s\nOpen it from Finder or Spotlight. Nexu updates itself from then on.\n' "$app"
  exit 0
fi
mkdir -p "${command%/*}" "${entry%/*}" "${icon%/*}"
if [ -e "$command" ] && [ ! -L "$command" ]; then
  printf 'Left %s alone: it is not a link to Nexu.\n' "$command"
else
  ln -sfn "$app/Nexu" "$command"
fi
cp "$app/com.4fuu.nexu.png" "$icon"
# Quoted, so a home directory with spaces works.
# shellcheck disable=SC2016
escaped="$(printf '%s' "$app/Nexu" | sed 's/\\/\\\\/g; s/"/\\"/g; s/`/\\`/g; s/\$/\\$/g; s/[&|\\]/\\&/g')"
# A terminal emulator, with the arguments xdg-terminal-exec passes it, so
# the desktop (Omarchy's Super+Return, its TUIs) can open Nexu as its terminal.
sed -e "s|^Exec=.*|Exec=\"$escaped\"|" -e 's|^Categories=.*|Categories=System;TerminalEmulator;|' \
  "$app/com.4fuu.nexu.desktop" > "$entry"
printf '%s\n' 'X-TerminalArgExec=-e' 'X-TerminalArgDir=--working-directory=' 'X-TerminalArgTitle=--title=' \
  'X-TerminalArgAppId=--app-id=' >> "$entry"
grep -q '^Categories=' "$entry" || printf '%s\n' 'Categories=System;TerminalEmulator;' >> "$entry"
omarchy_menu_add
printf 'Installed %s\nOpen it from your applications, or run nexu. Nexu updates itself from then on.\n' "$app"
# Missing libraries stop the app before it can say so itself.
if command -v ldd >/dev/null; then
  missing="$(ldd "$app/Nexu" 2>/dev/null | awk '/not found/ { printf "%s ", $1 }')"
  [ -z "$missing" ] || printf 'Nexu needs these libraries, which were not found: %s\n' "$missing"
fi
case ":${PATH:-}:" in *":${command%/*}:"*) ;; *) printf 'Add %s to your PATH to run nexu by name.\n' "${command%/*}" ;; esac

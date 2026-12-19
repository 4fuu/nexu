# Release and distribution

Nexu is built and distributed independently of Nex. It uses its own product
identity (`Nexu`, `com.4fuu.nexu`, `nexu`, `NEXU_*`, the `nexud` server binary)
and never trusts Nex's update source, signing key, download URLs, or install
directories. Both apps can be installed and run for the same user.

## Release identity

| Item | Value |
| --- | --- |
| Product / display name | `Nexu` |
| Bundle id | `com.4fuu.nexu` |
| Repository | `4fuu/nexu` |
| Command | `nexu` |
| Session server | `crates/nexd`, built as `nexud` (`nexud.exe` on Windows) |
| Runtime env prefix | `NEXU_*` (`NEXU_VERSION`, `NEXU_INSTALL_DIR`, `NEXU_HOME`, ...) |
| Stable assets | `nexu-windows-x86_64.zip`, `nexu-windows-aarch64.zip`, `nexu-macos-aarch64.tar.gz`, `nexu-linux-x86_64.tar.gz` |
| Versioned update assets | `Nexu-<version>-<platform>.<ext>` |

The release workflow sets `NEXU_VERSION` for the session-server and app builds
and passes the same version and monotonic build number to `nsh package`.

## Versioning

Release tags use `vYYYY.MDD.N` in the Hong Kong calendar (`Asia/Hong_Kong`):

- `YYYY` is the four-digit year.
- `MDD` is month * 100 + day, written as an integer with no leading zero. For
  example, 2026-08-19 is `2026.819.1` and 2026-12-19 is `2026.1219.1`.
- `N` is 1..99 and increases when more than one release is made on the same
  Hong Kong date.

The package build number is monotonic:

```
build = days since 2020-01-01 (Gregorian, UTC date arithmetic) * 100 + N
```

For example, `v2026.1219.1` is build `254401`. This order stays monotonic
across year boundaries (`v2026.1231.99` < `v2027.101.1`), unlike the old
`major*10000 + minor*100 + patch` formula. `scripts/release/version.mjs` is the
single implementation used by the workflow and tests; it also validates that
date, `N`, semver components and the u32 NSH build limit agree.

NSH requires a three-part semver version and a u32 build. Windows version
resources use the three version numbers as 16-bit fields (each must be at most
65535; this scheme uses a 4-digit major, month/day minor up to 1231 and patch
up to 99) and write the full build in the version string. macOS receives the
same `CFBundleShortVersionString` and `CFBundleVersion`. The release tooling
rejects versions or builds outside these bounds.

## Update trust and enabling releases

The committed `nsh.json` intentionally has no `"updater"` object. A build from
that file has `shellInfo().version == null`, so `src/state/updates.ts` disables
background checks and manual checks and never calls the updater. This is the
safe default for local builds, forks, and unconfigured clones.

A release build injects the update configuration at package time. The
repository never stores a signing key, and the committed `nsh.json` never
contains an upstream public key or download source.

To enable production releases, the maintainer responsible for keys must:

1. Generate an update key pair once outside this repository with NSH's keygen
   (`nsh keygen keys/update`), keep `update.secret` offline, and record the
   public key. Do not generate production keys from a build agent or commit
   either file.
2. In GitHub, create a protected environment named `nexu-release` with
   required reviewers and a deployment policy limited to protected release
   tags (`v*`; the signing job runs on tag refs). Store the secret
   `NEXU_UPDATE_KEY` in that environment (the base64 secret key) and the
   repository variable `NEXU_UPDATE_PUBLIC_KEY` (the base64 public key).
3. Protect `v*` tags so only maintainers can create them and only on reviewed
   commits on `main`. The workflow also refuses tags that are not ancestors of
   `origin/main`, and refuses repositories other than `4fuu/nexu`.
4. Push a protected tag `vYYYY.MDD.N`. No tag, merge, or release is created
   by the pull-request workflow, and manual `workflow_dispatch` runs never
   sign, publish, or propose bucket updates, even when dispatched on a tag.

Without `NEXU_UPDATE_PUBLIC_KEY`, a push to main skips packaging. A manual
`workflow_dispatch` run without the key still packages and verifies all four
platforms with updates disabled (`verify_packages.py --unconfigured` checks
that no updater metadata is embedded), uploads the verified test archives as
the `nexu-verified-test-packages` artifact, and never runs notes, signing,
publishing, or bucket updates. A manual dispatch on a configured tag can
build and verify the configured packages, but notes, signing, publishing, and
the bucket job are restricted to `push` events on tags, so it cannot publish.
On a pushed tag, a missing public key fails in the plan job; a missing
`NEXU_UPDATE_KEY` or a key pair that does not match fails in the signing job
before anything is published. The signing job never checks out or runs
repository code: it uses only the verified artifact, the pinned NSH CLI, and
inline Node key checks. The key is written to a private temporary file
(`umask 077`) and removed by its `EXIT` trap. The public key is also checked
against the prepared `nsh.json`, `nsh update-manifest` refuses a secret that
does not match the embedded public key, and the resulting `latest.json`
signature is verified again before and during publish. NSH signs the
domain-separated bytes `nsh-updater-manifest\0` followed by `latest.json`; the
workflow's inline verification checks that same framing.

The workflow's stages are separated:

- `plan`: validates the tag/version/repository and public-key configuration.
- `package`: builds the session server and packages all four platforms. On a
  configured run it uses the injected `nsh.json` (`updater.github = "4fuu/nexu"`
  and the configured public key); on a manual unconfigured dispatch it uses
  the committed `nsh.json` with no updater. No signing secret is available
  here.
- `verify`: verifies archive names, safe paths, required files, app metadata
  and macOS `Info.plist` values; configured runs also check embedded
  `id`/`version`/`build`/repository/public key, write `SHA256SUMS`, generate
  the pinned Scoop manifest candidate `nexu.json`, and upload the release
  artifact. Unconfigured runs use `--unconfigured`, reject embedded updater
  metadata, write `SHA256SUMS`, and upload `nexu-verified-test-packages`.
- `notes`: pushed-tag-only; generates GitHub release notes with contents write
  and no signing secret, uploading them for the signer and publisher.
- `sign`: pushed-tag-only; downloads the verified artifact and notes in a
  protected environment, checks the Ed25519 pair, signs `latest.json`, verifies
  the manifest signature, URLs and archive digests, and uploads the signed set.
- `publish`: pushed-tag-only; has no signing secret and no checkout. It
  serializes all releases with a job concurrency group, re-checks that the
  release does not exist and no newer release is already published, creates a
  draft with all assets, verifies the uploaded asset list, re-checks release
  ordering immediately before publishing, and publishes as latest. No draft
  is deleted automatically: a failed upload or ambiguous same-tag draft is
  left for manual review instead of risking another run's release. Inspect and
  remove a stale draft manually before retrying. An older tag whose job
  finishes after a newer release is refused instead of rolling `latest.json`
  back.
- `bucket`: pushed-tag-only, after publish. Downloads the verified release
  artifact and opens or reuses a pull request on a versioned
  `nexu/scoop-bucket-<version>` branch that adds or updates `bucket/nexu.json`.
  It never pushes to `main`.

`nsh update-manifest` requires an app directory with `nsh.json` and an entry
file; the verify job uploads a prepared `dist/release/nsh.json` plus an empty
`App.tsx` for the signing job.

## Installers and coexistence

`install.sh` (macOS Apple silicon / Linux x86_64) and `install.ps1` (Windows
x64 / ARM64) use only:

- `NEXU_VERSION` (or `--version` / `-Version`)
- `NEXU_INSTALL_DIR` (or `--dir` / `-InstallDir`)
- `NEXU_SHORTCUT_DIR` (Windows only: optional override for the Start Menu
  Programs directory; the isolated tests point it at a temporary directory so
  they never inspect or remove a real user shortcut)

They do not read Nex's `NEX_VERSION` or `NEX_INSTALL_DIR`. Defaults:

| Platform | Install location | Command / shortcut |
| --- | --- | --- |
| macOS arm64 | `~/Applications/Nexu.app` | app bundle |
| Linux x86_64 | `${XDG_DATA_HOME:-~/.local/share}/Nexu` | `~/.local/bin/nexu`, `com.4fuu.nexu.desktop` |
| Windows x64 / ARM64 | `%LOCALAPPDATA%\Programs\Nexu` | `Nexu.lnk` |

Ownership is checked before replacing, rolling back, or uninstalling. A
directory holding Nex (`Nex`, `nexd`, `com.huacnlee.nex`) is refused with a
message instead of being overwritten or removed. Explicitly passing a Nex
path (for example a directory whose leaf is `Nex`) is refused up front. Linux
installers manage only `com.4fuu.nexu.desktop`, its icon and the
`nexu managed block` in Omarchy's menu, leaving Nex's desktop files, links,
and `nex managed block` untouched. Uninstall refuses while `nexud --status`
reports running sessions, matching the lock-file behavior on Windows.

`install.ps1` also refuses to install or uninstall into a Scoop-managed Nexu
directory (`.../scoop/apps/nexu/...` or another root's
`.../apps/nexu/current` / `.../apps/nexu/<version>`), directing Scoop users to
`scoop update nexu`. Its uninstall removes `Nexu.lnk` only when the shortcut's
target is that installation's `Nexu.exe`; a shortcut targeting another Nexu
installation is preserved.

Unix upgrades unpack the new version into `.nexu-install.*`, then move the
existing app into a separate `.nexu-previous.*` backup outside the cleaned
staging directory. The backup is removed only after the new app is moved in
and verified. If moving the new app fails, the old version is restored; if
that restore also fails, the old app remains in the `.nexu-previous.*`
directory reported in the error message, and staging cleanup does not delete
it.

## Archive verification layout

Windows archives follow the NSH layout (`Nexu/Nexu.exe`, `Nexu/nsh/app.json`,
and `Nexu/nsh/assets/nsh-updater.json` in configured builds) with the two
ConPTY files placed beside the executable by `scripts/fetch-conpty.sh`
(`Nexu/conpty.dll` and `Nexu/OpenConsole.exe`).
`scripts/release/verify_packages.py` parses the PE headers of all four files
and requires machine `0x8664` (x86_64) in
`nexu-windows-x86_64.zip` and `0xaa64` (aarch64) in
`nexu-windows-aarch64.zip`, in both configured and unconfigured modes.
Cross-architecture copies and mixed-architecture archives are rejected.

## Scoop

Scoop owns installation and upgrades for its copy of Nexu. The verify job
generates `nexu.json` (also attached to the release for submission to a
reviewed Scoop bucket) with:

- pinned `releases/download/v<version>/...` URLs for `64bit` and `arm64`;
- explicit `sha256:<hex>` hashes from `SHA256SUMS` for both architectures;
- `extract_dir: "Nexu"`, a `nexu` shim for `Nexu.exe`, and a `Nexu` shortcut,
  distinct from Nex's names;
- no self-replacement path in the app.

When the app executable is under a Scoop layout (`.../scoop/apps/nexu/...` or
another root's `apps/nexu/current`/version directory), `updates.ts` detects it
from `Nex.executablePath()`, the running app executable path. It does not use
`Nex.serverBinary()`, so a missing bundled server, `NEXU_SERVER_BIN` pointing
elsewhere, or a host with the server under another path cannot make a
non-Scoop install look Scoop-managed (and vice versa). Background checks,
download, install-on-quit, and manual self-replacement are disabled; the UI
only shows `Run scoop update nexu to update Nexu.` This check does not rely on
`canInstall`, because a per-user Scoop directory is writable. The app's own
`Nexu.exe`, `nexud.exe`, shortcut and command never overwrite Nex's Scoop
install, shortcut, or shim.

This repository is also the reviewable Scoop bucket source: after a pushed
tag is published, the `bucket` workflow job proposes `bucket/nexu.json` in a
pull request from `nexu/scoop-bucket-<version>` against `main`. The file is
intentionally not committed as a placeholder before the first release. If the
review branch does not exist, the job pushes it normally. If it already exists,
the job reuses it only when its tree exactly matches the generated commit;
if the branch has diverged (for example after a manual review commit), the job
stops with an explicit error and never force-pushes over it. Merge the
reviewed PR to put `bucket/nexu.json` on `main`, after which installs can use
`scoop bucket add nexu https://github.com/4fuu/nexu` and `scoop install nexu`.
The workflow never writes `main` directly. If the repository disallows GitHub
Actions from creating pull requests, the job still pushes the new review
branch; open the PR manually, or download the verified `nexu.json` release
artifact and copy it to `bucket/nexu.json` on a branch for review.

## Update UI safety

- `src/state/updates.ts` disables updates when no updater is configured.
- Scoop installs show only the `scoop update nexu` hint and never call
  download or install; detection follows the app executable path only.
- Manual fallback for an update this run cannot install always opens
  `https://github.com/4fuu/nexu/releases/latest`, not a manifest-provided URL.
- The ready notice no longer promises that tabs or sessions are lossless.
- Only an active connection to an external server permits automatic installation on quit. An embedded or unknown connection requires confirmation before restarting, even when the `nexud` binary is present.
- Replacement failures leave Nexu as it was and tell the user to
  close locking programs or end sessions and retry later. Cross-version
  reconnect behavior on Windows still needs real-machine verification before
  claiming lossless updates.

## Local verification

The release workflow's verify job runs:

```sh
node --test scripts/release/version.test.mjs
python3 -m unittest scripts/release/test_release_tools.py
bash scripts/release/test_install.sh
pwsh -NoLogo -NoProfile -File scripts/release/test_install.ps1  # when pwsh is installed
```

`scripts/release/version.test.mjs` covers Hong Kong date rollover, version and
build monotonicity, malformed versions, Ed25519 key validation and matching,
`nsh.json` injection/refusal, the unconfigured committed `nsh.json`, and the
Scoop manifest. `test_release_tools.py` tests archive verification and failure
paths (missing server, wrong public key, wrong embedded build, unsafe path,
mismatched stable/versioned archives, wrong macOS identity, unconfigured
builds with no updater and rejection of embedded updater metadata in that
mode, plus PE machine checks for all four Windows files in both architectures
and release modes, including cross-architecture and mixed-file archives).
`test_install.sh` and `test_install.ps1` use isolated temporary homes,
temporary shortcut directories and fake download endpoints to verify install,
uninstall, x64/ARM64 selection, coexistence with Nex, refusals, Scoop-managed
path refusal, shortcut preservation/removal, successful rollback, Unix
double-failure backup preservation and reported path, and preservation of the
installed version after checksum, missing file, wrong-product, and unsafe-path
failures.
`tests/update-notice.test.tsx` covers the update UI, fixed release-page
fallback, unconfigured builds, Scoop detection from the app executable with
mismatched server paths, and embedded/detached server install behavior.

A full local packaging check can copy the repo `nsh.json` into a scratch app,
inject a throwaway test key with `scripts/release/prepare.mjs`, run
`nsh package --target linux`, copy `nexud` beside the app and verify with
`scripts/release/verify_packages.py` and `nsh update-manifest`. This was used
to confirm the embedded `nsh-updater.json`, manifest signature rejection with
a wrong key, and the 2026.1219.1 build `254401`; it does not prove Windows
lock behavior or macOS notarization on this Linux host.

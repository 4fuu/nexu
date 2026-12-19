#!/usr/bin/env python3
"""Verify the four Nexu release archives and write SHA256SUMS.

Checks the stable and versioned archive pairs, safe archive paths, required
files, Windows PE machine types, app metadata (and, for configured builds,
embedded updater metadata with version, build, id, repository and update
public key) and macOS Info.plist values before anything is signed or
published. With ``--unconfigured`` it verifies test packages built without an
update source and rejects any embedded updater configuration.
"""

from __future__ import annotations

import argparse
import base64
import binascii
import datetime as dt
import hashlib
import json
import plistlib
import re
import sys
import tarfile
import zipfile
from pathlib import Path

APP_ID = "com.4fuu.nexu"
APP_NAME = "Nexu"
REPOSITORY = "4fuu/nexu"

PLATFORMS = {
    "windows-x86_64": {
        "stable": "nexu-windows-x86_64.zip",
        "ext": "zip",
        "top": "Nexu/",
        "exe": "Nexu/Nexu.exe",
        "server": "Nexu/nexud.exe",
        "updater": "Nexu/nsh/assets/nsh-updater.json",
        "app": "Nexu/nsh/app.json",
        "extra": ["Nexu/conpty.dll", "Nexu/OpenConsole.exe"],
        "pe": ["Nexu/Nexu.exe", "Nexu/nexud.exe", "Nexu/conpty.dll", "Nexu/OpenConsole.exe"],
        "machine": 0x8664,
        "machine_name": "x86_64",
    },
    "windows-aarch64": {
        "stable": "nexu-windows-aarch64.zip",
        "ext": "zip",
        "top": "Nexu/",
        "exe": "Nexu/Nexu.exe",
        "server": "Nexu/nexud.exe",
        "updater": "Nexu/nsh/assets/nsh-updater.json",
        "app": "Nexu/nsh/app.json",
        "extra": ["Nexu/conpty.dll", "Nexu/OpenConsole.exe"],
        "pe": ["Nexu/Nexu.exe", "Nexu/nexud.exe", "Nexu/conpty.dll", "Nexu/OpenConsole.exe"],
        "machine": 0xAA64,
        "machine_name": "aarch64",
    },
    "macos-aarch64": {
        "stable": "nexu-macos-aarch64.tar.gz",
        "ext": "tar.gz",
        "top": "Nexu.app/",
        "exe": "Nexu.app/Contents/MacOS/Nexu",
        "server": "Nexu.app/Contents/MacOS/nexud",
        "updater": "Nexu.app/Contents/Resources/nsh/assets/nsh-updater.json",
        "app": "Nexu.app/Contents/Resources/nsh/app.json",
        "extra": ["Nexu.app/Contents/Info.plist"],
    },
    "linux-x86_64": {
        "stable": "nexu-linux-x86_64.tar.gz",
        "ext": "tar.gz",
        "top": "Nexu/",
        "exe": "Nexu/Nexu",
        "server": "Nexu/nexud",
        "updater": "Nexu/nsh/assets/nsh-updater.json",
        "app": "Nexu/nsh/app.json",
        "extra": ["Nexu/com.4fuu.nexu.desktop", "Nexu/com.4fuu.nexu.png"],
    },
}

PLATFORM_ORDER = ["windows-x86_64", "windows-aarch64", "macos-aarch64", "linux-x86_64"]


class VerifyError(Exception):
    pass


def expected_build(version: str) -> int:
    match = re.fullmatch(r"(\d{4})\.([1-9]\d{0,3})\.([1-9]\d?)", version)
    if not match:
        raise VerifyError(f"version {version!r} is not YYYY.MDD.N")
    year, mdd, n = int(match.group(1)), int(match.group(2)), int(match.group(3))
    month, day = divmod(mdd, 100)
    if not 2020 <= year <= 9999 or not 1 <= month <= 12 or not 1 <= n <= 99:
        raise VerifyError(f"version {version!r} is out of range")
    try:
        date = dt.date(year, month, day)
    except ValueError as error:
        raise VerifyError(f"version {version!r}: {error}") from error
    days = (date - dt.date(2020, 1, 1)).days
    build = days * 100 + n
    if not 1 <= build <= 0xFFFFFFFF:
        raise VerifyError(f"version {version!r} has build {build} outside u32")
    return build


def validate_public_key(value: str) -> str:
    text = value.strip()
    if len(text) != 44 or not re.fullmatch(r"[A-Za-z0-9+/]{43}=", text):
        raise VerifyError("update public key must be a 32-byte base64 Ed25519 key")
    try:
        raw = base64.b64decode(text, validate=True)
    except binascii.Error as error:
        raise VerifyError("update public key is not valid base64") from error
    if len(raw) != 32 or base64.b64encode(raw).decode() != text:
        raise VerifyError("update public key must be a 32-byte base64 Ed25519 key")
    return text


def sha256_file(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as handle:
        for chunk in iter(lambda: handle.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def pe_machine(data: bytes, archive: str, name: str) -> int:
    if len(data) < 0x40 or data[:2] != b"MZ":
        raise VerifyError(f"{archive}: {name} is not a PE executable (missing MZ header)")
    offset = int.from_bytes(data[0x3C:0x40], "little")
    if offset + 6 > len(data):
        raise VerifyError(f"{archive}: {name} is not a PE executable (truncated PE header)")
    if data[offset : offset + 4] != b"PE\0\0":
        raise VerifyError(f"{archive}: {name} is not a PE executable (missing PE signature)")
    return int.from_bytes(data[offset + 4 : offset + 6], "little")


def safe_member(name: str, top: str, archive: str) -> str:
    normalized = name.replace("\\", "/")
    if normalized.startswith("/") or re.match(r"^[A-Za-z]:", normalized):
        raise VerifyError(f"{archive}: absolute archive path {name!r}")
    stripped = normalized.rstrip("/")
    parts = stripped.split("/")
    if any(part in ("", ".", "..") for part in parts):
        raise VerifyError(f"{archive}: unsafe archive path {name!r}")
    if stripped != top.rstrip("/") and not normalized.startswith(top):
        raise VerifyError(f"{archive}: entry outside {top}: {name!r}")
    return normalized


def read_archive(path: Path, info: dict) -> dict[str, bytes]:
    files: dict[str, bytes] = {}
    archive = path.name
    top = info["top"]
    if info["ext"] == "zip":
        try:
            with zipfile.ZipFile(path) as zf:
                for member in zf.infolist():
                    name = safe_member(member.filename, top, archive)
                    if member.is_dir():
                        continue
                    if name in files:
                        raise VerifyError(f"{archive}: duplicate entry {name}")
                    files[name] = zf.read(member)
        except zipfile.BadZipFile as error:
            raise VerifyError(f"{archive}: not a valid zip: {error}") from error
    else:
        try:
            with tarfile.open(path, "r:gz") as tf:
                for member in tf.getmembers():
                    name = safe_member(member.name, top, archive)
                    if member.isdir():
                        continue
                    if not member.isfile():
                        raise VerifyError(f"{archive}: non-regular entry {name}")
                    if name in files:
                        raise VerifyError(f"{archive}: duplicate entry {name}")
                    handle = tf.extractfile(member)
                    if handle is None:
                        raise VerifyError(f"{archive}: unreadable entry {name}")
                    files[name] = handle.read()
        except (tarfile.TarError, OSError) as error:
            raise VerifyError(f"{archive}: not a valid tar.gz: {error}") from error
    return files


def verify_metadata(
    files: dict[str, bytes],
    info: dict,
    archive: str,
    version: str,
    build: int,
    public_key: str | None,
) -> None:
    required = [info["exe"], info["server"], info["app"], *info["extra"]]
    if public_key is not None:
        required.append(info["updater"])
    missing = [name for name in required if name not in files]
    if missing:
        raise VerifyError(f"{archive}: missing {', '.join(missing)}")

    if "machine" in info:
        expected_machine = info["machine"]
        for name in info["pe"]:
            actual = pe_machine(files[name], archive, name)
            if actual != expected_machine:
                raise VerifyError(
                    f"{archive}: {name} PE machine is 0x{actual:04x}, "
                    f"expected 0x{expected_machine:04x} ({info['machine_name']})"
                )

    if public_key is None:
        if info["updater"] in files:
            raise VerifyError(f"{archive}: unconfigured build must not embed {info['updater']}")
    else:
        try:
            updater = json.loads(files[info["updater"]])
        except (UnicodeDecodeError, json.JSONDecodeError) as error:
            raise VerifyError(f"{archive}: invalid updater config: {error}") from error
        expected_updater = {
            "id": APP_ID,
            "name": APP_NAME,
            "version": version,
            "build": build,
            "github": REPOSITORY,
            "publicKey": public_key,
        }
        for key, expected in expected_updater.items():
            if updater.get(key) != expected:
                raise VerifyError(
                    f"{archive}: updater {key} is {updater.get(key)!r}, expected {expected!r}"
                )
        for forbidden in ("url", "channels", "source", "allowHttp"):
            if forbidden in updater:
                raise VerifyError(f"{archive}: updater must not set {forbidden!r}")

    try:
        app = json.loads(files[info["app"]])
    except (UnicodeDecodeError, json.JSONDecodeError) as error:
        raise VerifyError(f"{archive}: invalid app.json: {error}") from error
    if app.get("id") != APP_ID or app.get("name") != APP_NAME:
        raise VerifyError(f"{archive}: app.json does not identify {APP_NAME} ({APP_ID})")
    if app.get("version") != version:
        raise VerifyError(f"{archive}: app.json version is {app.get('version')!r}, expected {version!r}")

    if info["top"] == "Nexu.app/":
        try:
            plist = plistlib.loads(files["Nexu.app/Contents/Info.plist"])
        except Exception as error:  # noqa: BLE001 - plistlib raises several types
            raise VerifyError(f"{archive}: invalid Info.plist: {error}") from error
        for key, expected in (
            ("CFBundleIdentifier", APP_ID),
            ("CFBundleName", APP_NAME),
            ("CFBundleExecutable", APP_NAME),
            ("CFBundleShortVersionString", version),
            ("CFBundleVersion", str(build)),
        ):
            if str(plist.get(key)) != expected:
                raise VerifyError(
                    f"{archive}: Info.plist {key} is {plist.get(key)!r}, expected {expected!r}"
                )


def verify_dist(dist: Path, version: str, build: int, public_key: str | None = None) -> dict[str, str]:
    computed = expected_build(version)
    if build != computed:
        raise VerifyError(f"build {build} does not match {version}'s build {computed}")
    if public_key is not None:
        public_key = validate_public_key(public_key)
    sums: dict[str, str] = {}
    for platform in PLATFORM_ORDER:
        info = PLATFORMS[platform]
        stable = dist / info["stable"]
        versioned = dist / f"Nexu-{version}-{platform}.{info['ext']}"
        for path in (stable, versioned):
            if not path.is_file():
                raise VerifyError(f"missing archive {path.name}")
        stable_hash = sha256_file(stable)
        versioned_hash = sha256_file(versioned)
        if stable_hash != versioned_hash:
            raise VerifyError(f"{stable.name} and {versioned.name} differ")
        files = read_archive(stable, info)
        verify_metadata(files, info, stable.name, version, build, public_key)
        sums[info["stable"]] = stable_hash
    checksums = dist / "SHA256SUMS"
    checksums.write_text(
        "".join(f"{sums[PLATFORMS[p]['stable']]}  {PLATFORMS[p]['stable']}\n" for p in PLATFORM_ORDER)
    )
    return sums


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--dist", required=True, type=Path)
    parser.add_argument("--version", required=True)
    parser.add_argument("--build", required=True, type=int)
    mode = parser.add_mutually_exclusive_group(required=True)
    mode.add_argument("--public-key")
    mode.add_argument("--unconfigured", action="store_true")
    args = parser.parse_args()
    public_key = None if args.unconfigured else args.public_key
    try:
        sums = verify_dist(args.dist.resolve(), args.version, args.build, public_key)
    except VerifyError as error:
        print(f"error: {error}", file=sys.stderr)
        sys.exit(1)
    for name, digest in sums.items():
        print(f"verified {name} sha256:{digest}")
    suffix = " with updates disabled" if args.unconfigured else ""
    print(f"verified {len(sums)} platform archives for Nexu {args.version} ({args.build}){suffix}")


if __name__ == "__main__":
    main()

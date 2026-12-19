#!/usr/bin/env python3
"""Tests for scripts/release/verify_packages.py with synthetic archives."""

from __future__ import annotations

import base64
import io
import json
import plistlib
import re
import struct
import sys
import tarfile
import tempfile
import unittest
import zipfile
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import verify_packages as vp  # noqa: E402

PUBLIC_KEY = base64.b64encode(bytes(range(32))).decode()
VERSION = "2026.1219.1"
BUILD = 254401


def pe_bytes(machine: int) -> bytes:
    data = bytearray(0x80)
    data[0:2] = b"MZ"
    struct.pack_into("<I", data, 0x3C, 0x40)
    data[0x40:0x44] = b"PE\0\0"
    struct.pack_into("<H", data, 0x44, machine)
    return bytes(data)


def metadata_files(info: dict, *, configured: bool = True) -> dict[str, bytes]:
    machine = info.get("machine")
    files = {
        info["exe"]: pe_bytes(machine) if machine is not None else b"executable",
        info["server"]: pe_bytes(machine) if machine is not None else b"server",
        info["app"]: json.dumps(
            {"name": "Nexu", "id": "com.4fuu.nexu", "version": VERSION, "appearance": "system"}
        ).encode(),
    }
    if configured:
        files[info["updater"]] = json.dumps(
            {
                "id": "com.4fuu.nexu",
                "version": VERSION,
                "name": "Nexu",
                "github": "4fuu/nexu",
                "publicKey": PUBLIC_KEY,
                "build": BUILD,
            }
        ).encode()
    for name in info["extra"]:
        if name.endswith("Info.plist"):
            files[name] = plistlib.dumps(
                {
                    "CFBundleIdentifier": "com.4fuu.nexu",
                    "CFBundleName": "Nexu",
                    "CFBundleExecutable": "Nexu",
                    "CFBundleShortVersionString": VERSION,
                    "CFBundleVersion": str(BUILD),
                }
            )
        elif machine is not None:
            files[name] = pe_bytes(machine)
        else:
            files[name] = b"file:" + name.encode()
    return files


def write_archive(path: Path, info: dict, files: dict[str, bytes], extra_names: list[str] | None = None) -> None:
    names = list(files) + (extra_names or [])
    if info["ext"] == "zip":
        with zipfile.ZipFile(path, "w", zipfile.ZIP_DEFLATED) as zf:
            for name in names:
                data = files.get(name, b"extra")
                if name.endswith("/"):
                    zf.writestr(name, b"")
                else:
                    zf.writestr(name, data)
    else:
        with tarfile.open(path, "w:gz") as tf:
            for name in names:
                data = files.get(name, b"extra")
                member = tarfile.TarInfo(name)
                if name.endswith("/"):
                    member.type = tarfile.DIRTYPE
                    tf.addfile(member)
                else:
                    member.size = len(data)
                    tf.addfile(member, io.BytesIO(data))


def make_dist(root: Path, *, mutate=None, configured: bool = True) -> Path:
    dist = root / "dist"
    dist.mkdir()
    for platform in vp.PLATFORM_ORDER:
        info = vp.PLATFORMS[platform]
        files = metadata_files(info, configured=configured)
        if mutate:
            mutate(platform, info, files)
        stable = dist / info["stable"]
        write_archive(stable, info, files)
        versioned_name = f"Nexu-{VERSION}-{platform}.{info['ext']}"
        (dist / versioned_name).write_bytes(stable.read_bytes())
    return dist


class VerifyPackagesTest(unittest.TestCase):
    def test_success_writes_checksums_and_verifies_all_metadata(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            dist = make_dist(Path(tmp))
            sums = vp.verify_dist(dist, VERSION, BUILD, PUBLIC_KEY)
            self.assertEqual(list(sums), [vp.PLATFORMS[p]["stable"] for p in vp.PLATFORM_ORDER])
            self.assertEqual(len(sums), 4)
            lines = (dist / "SHA256SUMS").read_text().splitlines()
            self.assertEqual(len(lines), 4)
            self.assertIn(f"{sums['nexu-windows-aarch64.zip']}  nexu-windows-aarch64.zip", lines)

    def test_rejects_wrong_public_key(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            dist = make_dist(Path(tmp))
            other = base64.b64encode(bytes(range(1, 33))).decode()
            with self.assertRaisesRegex(vp.VerifyError, "publicKey"):
                vp.verify_dist(dist, VERSION, BUILD, other)

    def test_unconfigured_builds_verify_without_any_updater_metadata(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            dist = make_dist(Path(tmp), configured=False)
            sums = vp.verify_dist(dist, VERSION, BUILD, None)
            self.assertEqual(len(sums), 4)
            lines = (dist / "SHA256SUMS").read_text().splitlines()
            self.assertEqual(len(lines), 4)

    def test_unconfigured_mode_rejects_an_embedded_updater(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            dist = make_dist(Path(tmp), configured=True)
            with self.assertRaisesRegex(vp.VerifyError, "unconfigured build must not embed .*nsh-updater.json"):
                vp.verify_dist(dist, VERSION, BUILD, None)

    def test_configured_mode_still_requires_updater_metadata(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            dist = make_dist(Path(tmp), configured=False)
            with self.assertRaisesRegex(vp.VerifyError, "missing .*nsh-updater.json"):
                vp.verify_dist(dist, VERSION, BUILD, PUBLIC_KEY)

    def test_rejects_missing_server_binary(self) -> None:
        def mutate(platform, info, files):
            if platform == "windows-aarch64":
                files.pop(info["server"])

        with tempfile.TemporaryDirectory() as tmp:
            dist = make_dist(Path(tmp), mutate=mutate)
            with self.assertRaisesRegex(vp.VerifyError, r"windows-aarch64.*missing Nexu/nexud.exe"):
                vp.verify_dist(dist, VERSION, BUILD, PUBLIC_KEY)

    def test_rejects_wrong_embedded_version_or_build(self) -> None:
        def mutate(platform, info, files):
            if platform == "linux-x86_64":
                data = json.loads(files[info["updater"]])
                data["build"] -= 1
                files[info["updater"]] = json.dumps(data).encode()

        with tempfile.TemporaryDirectory() as tmp:
            dist = make_dist(Path(tmp), mutate=mutate)
            with self.assertRaisesRegex(vp.VerifyError, "updater build"):
                vp.verify_dist(dist, VERSION, BUILD, PUBLIC_KEY)

    def test_rejects_unsafe_archive_path(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            dist = Path(tmp) / "dist"
            dist.mkdir()
            for platform in vp.PLATFORM_ORDER:
                info = vp.PLATFORMS[platform]
                files = metadata_files(info)
                extra = ["Nexu/../escape"] if platform == "linux-x86_64" else None
                write_archive(dist / info["stable"], info, files, extra_names=extra)
                (dist / f"Nexu-{VERSION}-{platform}.{info['ext']}").write_bytes(
                    (dist / info["stable"]).read_bytes()
                )
            with self.assertRaisesRegex(vp.VerifyError, "unsafe archive path"):
                vp.verify_dist(dist, VERSION, BUILD, PUBLIC_KEY)

    def test_rejects_mismatched_stable_and_versioned_archive(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            dist = make_dist(Path(tmp))
            target = dist / f"Nexu-{VERSION}-linux-x86_64.tar.gz"
            target.write_bytes(target.read_bytes() + b"\0")
            with self.assertRaisesRegex(vp.VerifyError, "differ"):
                vp.verify_dist(dist, VERSION, BUILD, PUBLIC_KEY)

    def test_rejects_build_that_does_not_match_version(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            dist = make_dist(Path(tmp))
            with self.assertRaisesRegex(vp.VerifyError, "does not match"):
                vp.verify_dist(dist, VERSION, BUILD + 1, PUBLIC_KEY)

    def test_rejects_macos_plist_identity(self) -> None:
        def mutate(platform, info, files):
            if platform == "macos-aarch64":
                plist = plistlib.loads(files["Nexu.app/Contents/Info.plist"])
                plist["CFBundleIdentifier"] = "com.huacnlee.nex"
                files["Nexu.app/Contents/Info.plist"] = plistlib.dumps(plist)

        with tempfile.TemporaryDirectory() as tmp:
            dist = make_dist(Path(tmp), mutate=mutate)
            with self.assertRaisesRegex(vp.VerifyError, "CFBundleIdentifier"):
                vp.verify_dist(dist, VERSION, BUILD, PUBLIC_KEY)

    def test_rejects_cross_architecture_windows_archive_in_both_modes(self) -> None:
        for configured in (True, False):
            with self.subTest(configured=configured), tempfile.TemporaryDirectory() as tmp:
                dist = make_dist(Path(tmp), configured=configured)
                x64 = dist / "nexu-windows-x86_64.zip"
                arm = dist / "nexu-windows-aarch64.zip"
                arm.write_bytes(x64.read_bytes())
                (dist / f"Nexu-{VERSION}-windows-aarch64.zip").write_bytes(arm.read_bytes())
                with self.assertRaisesRegex(
                    vp.VerifyError,
                    r"nexu-windows-aarch64\.zip: Nexu/Nexu\.exe PE machine is 0x8664, expected 0xaa64",
                ):
                    vp.verify_dist(dist, VERSION, BUILD, PUBLIC_KEY if configured else None)

    def test_rejects_each_wrong_windows_pe_machine_in_mixed_archives(self) -> None:
        for configured in (True, False):
            for platform in ("windows-x86_64", "windows-aarch64"):
                info = vp.PLATFORMS[platform]
                other = "windows-aarch64" if platform == "windows-x86_64" else "windows-x86_64"
                wrong = vp.PLATFORMS[other]["machine"]
                for pe_name in info["pe"]:
                    with (
                        self.subTest(configured=configured, platform=platform, file=pe_name),
                        tempfile.TemporaryDirectory() as tmp,
                    ):
                        def mutate(p, platform_info, files, *, target=platform, pe_name=pe_name, wrong=wrong):
                            if p == target:
                                files[pe_name] = pe_bytes(wrong)

                        dist = make_dist(Path(tmp), mutate=mutate, configured=configured)
                        pattern = (
                            re.escape(Path(info["stable"]).name)
                            + r": "
                            + re.escape(pe_name)
                            + rf" PE machine is 0x{wrong:04x}, expected 0x{info['machine']:04x}"
                        )
                        with self.assertRaisesRegex(vp.VerifyError, pattern):
                            vp.verify_dist(dist, VERSION, BUILD, PUBLIC_KEY if configured else None)

    def test_rejects_non_pe_windows_payload_in_both_modes(self) -> None:
        for configured in (True, False):
            with self.subTest(configured=configured), tempfile.TemporaryDirectory() as tmp:
                def mutate(platform, info, files):
                    if platform == "windows-aarch64":
                        files["Nexu/OpenConsole.exe"] = b"not a PE file"

                dist = make_dist(Path(tmp), mutate=mutate, configured=configured)
                with self.assertRaisesRegex(
                    vp.VerifyError,
                    r"nexu-windows-aarch64\.zip: Nexu/OpenConsole\.exe is not a PE executable",
                ):
                    vp.verify_dist(dist, VERSION, BUILD, PUBLIC_KEY if configured else None)


if __name__ == "__main__":
    unittest.main()

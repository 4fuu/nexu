import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

import { decodeKey, checkKeyPair, validatePublicKey } from "./keys.mjs";
import { scoopManifest } from "./scoop.mjs";
import {
  compareVersions,
  hongKongDate,
  parseTag,
  parseVersion,
  versionFromDate,
} from "./version.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const repo = path.resolve(here, "../..");
const prepare = path.join(here, "prepare.mjs");

function runNode(script, args) {
  return spawnSync(process.execPath, [script, ...args], { encoding: "utf8" });
}

function ephemeralKeys() {
  const { publicKey, privateKey } = crypto.generateKeyPairSync("ed25519");
  const spki = publicKey.export({ format: "der", type: "spki" });
  const pkcs8 = privateKey.export({ format: "der", type: "pkcs8" });
  return {
    publicKey: spki.subarray(spki.length - 32).toString("base64"),
    secretKey: pkcs8.subarray(pkcs8.length - 32).toString("base64"),
  };
}

test("Hong Kong calendar date changes at 16:00 UTC", () => {
  assert.equal(hongKongDate(new Date("2026-12-19T15:59:59Z")).date, "2026-12-19");
  assert.equal(hongKongDate(new Date("2026-12-19T16:00:00Z")).date, "2026-12-20");
  assert.equal(hongKongDate(new Date("2026-12-19T16:00:00Z")).month, 12);
});

test("date versions use month * 100 + day without leading zeros", () => {
  assert.deepEqual(versionFromDate("2026-08-19", 1), {
    version: "2026.819.1",
    year: 2026,
    mdd: 819,
    month: 8,
    day: 19,
    n: 1,
    date: "2026-08-19",
    build: 242201,
  });
  assert.equal(versionFromDate("2026-12-19", 1).version, "2026.1219.1");
  assert.equal(versionFromDate("2026-12-19", 1).build, 254401);
  assert.equal(versionFromDate("2026-01-01", 1).version, "2026.101.1");
  assert.equal(versionFromDate("2026-10-01", 99).version, "2026.1001.99");
  assert.equal(versionFromDate("2028-02-29", 1).version, "2028.229.1");
});

test("build numbers follow version order across year boundaries and same-day releases", () => {
  const dec31 = versionFromDate("2026-12-31", 99).build;
  const jan1 = versionFromDate("2027-01-01", 1).build;
  assert.ok(dec31 < jan1, `${dec31} should be below ${jan1}`);
  assert.ok(versionFromDate("2026-12-19", 1).build < versionFromDate("2026-12-19", 2).build);
  assert.ok(versionFromDate("2026-12-19", 99).build < versionFromDate("2026-12-20", 1).build);
  const oldFormula = (v) => {
    const [major, minor, patch] = v.split(".").map(Number);
    return major * 10000 + minor * 100 + patch;
  };
  assert.ok(oldFormula("2026.1219.1") > oldFormula("2027.101.1"));
});

test("rejects malformed or out-of-range versions", () => {
  for (const value of [
    "2026.001.1",
    "2026.101.0",
    "2026.101.100",
    "2026.100.1",
    "2026.133.1",
    "2026.1232.1",
    "2026.229.1",
    "2026.1219.1-beta",
    "v2026.1219.1",
    "2019.1231.1",
  ]) {
    assert.throws(() => parseVersion(value), /version|month|day|date|calendar|year|N/);
  }
  assert.equal(parseTag("v2026.1219.1").version, "2026.1219.1");
  assert.throws(() => parseTag("2026.1219.1"), /start with v/);
  assert.throws(() => versionFromDate("2027-02-29", 1), /calendar date/);
  assert.throws(() => versionFromDate("2026-12-19", 0), /N/);
  assert.throws(() => versionFromDate("2026-12-19", 100), /N/);
});

test("release tags compare numerically, including old semver tags", () => {
  assert.equal(compareVersions("v2026.1219.1", "v2026.1219.1"), 0);
  assert.equal(compareVersions("v2026.1220.1", "v2026.1219.99"), 1);
  assert.equal(compareVersions("v2027.101.1", "v2026.1231.99"), 1);
  assert.equal(compareVersions("v0.3.0", "v2026.1219.1"), -1);
});

test("Ed25519 update keys are raw 32-byte base64 and must match", () => {
  const { publicKey, secretKey } = ephemeralKeys();
  assert.equal(decodeKey(publicKey, "public").length, 32);
  assert.equal(validatePublicKey(`${publicKey}\n`), publicKey);
  assert.equal(checkKeyPair(publicKey, `${secretKey}\n`), publicKey);
  const other = ephemeralKeys();
  assert.throws(() => checkKeyPair(publicKey, other.secretKey), /does not match/);
  assert.throws(() => validatePublicKey("not base64"), /base64/);
  assert.throws(() => validatePublicKey(`${publicKey.slice(0, -2)}==`), /32-byte base64/);
  assert.throws(() => validatePublicKey(`${publicKey}\n${publicKey}`), /one base64|32-byte/);
});

test("prepare injects release metadata into nsh.json and rejects mismatches", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "nexu-prepare-"));
  try {
    const { publicKey } = ephemeralKeys();
    const source = path.join(dir, "nsh.json");
    const target = path.join(dir, "release", "nsh.json");
    fs.copyFileSync(path.join(repo, "nsh.json"), source);

    let result = runNode(prepare, [
      "--nsh-json", source,
      "--out", target,
      "--tag", "v2026.1220.2",
      "--public-key", publicKey,
    ]);
    assert.equal(result.status, 0, result.stderr);
    const prepared = JSON.parse(fs.readFileSync(target, "utf8"));
    assert.equal(prepared.name, "Nexu");
    assert.equal(prepared.id, "com.4fuu.nexu");
    assert.equal(prepared.version, "2026.1220.2");
    assert.equal(prepared.build, 254502);
    assert.deepEqual(prepared.updater, { github: "4fuu/nexu", publicKey });
    assert.equal(JSON.parse(fs.readFileSync(source, "utf8")).updater, undefined);

    result = runNode(prepare, [
      "--nsh-json", source,
      "--out", target,
      "--version", "2026.1220.2",
      "--build", "254501",
      "--public-key", publicKey,
    ]);
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /does not match/);

    result = runNode(prepare, [
      "--nsh-json", source,
      "--out", target,
      "--version", "2026.1220.2",
    ]);
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /empty|base64/);

    const wrong = path.join(dir, "wrong.json");
    fs.writeFileSync(wrong, JSON.stringify({ name: "Nex", id: "com.huacnlee.nex" }));
    result = runNode(prepare, [
      "--nsh-json", wrong,
      "--out", target,
      "--version", "2026.1220.2",
      "--public-key", publicKey,
    ]);
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /expected name/);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("committed nsh.json is unconfigured and matches the version scheme", () => {
  const config = JSON.parse(fs.readFileSync(path.join(repo, "nsh.json"), "utf8"));
  assert.equal(config.name, "Nexu");
  assert.equal(config.id, "com.4fuu.nexu");
  assert.equal(config.updater, undefined);
  assert.equal(config.version, "2026.1219.1");
  assert.equal(config.build, parseVersion(config.version).build);
  assert.equal(config.build, 254401);
});

test("Scoop manifest pins both architectures, hashes, extract_dir and shortcut", () => {
  const sums = new Map([
    ["nexu-windows-x86_64.zip", "a".repeat(64)],
    ["nexu-windows-aarch64.zip", "b".repeat(64)],
  ]);
  const manifest = scoopManifest("2026.1219.1", sums);
  assert.equal(manifest.version, "2026.1219.1");
  assert.equal(manifest.architecture["64bit"].url,
    "https://github.com/4fuu/nexu/releases/download/v2026.1219.1/nexu-windows-x86_64.zip");
  assert.equal(manifest.architecture["64bit"].hash, `sha256:${"a".repeat(64)}`);
  assert.equal(manifest.architecture.arm64.url,
    "https://github.com/4fuu/nexu/releases/download/v2026.1219.1/nexu-windows-aarch64.zip");
  assert.equal(manifest.architecture.arm64.hash, `sha256:${"b".repeat(64)}`);
  assert.equal(manifest.architecture["64bit"].extract_dir, "Nexu");
  assert.equal(manifest.architecture.arm64.extract_dir, "Nexu");
  assert.deepEqual(manifest.bin, [["Nexu.exe", "nexu"]]);
  assert.deepEqual(manifest.shortcuts, [["Nexu.exe", "Nexu"]]);
  assert.ok(!JSON.stringify(manifest).includes("huacnlee"));
  assert.throws(() => scoopManifest("2026.1219.1", new Map([["nexu-windows-x86_64.zip", "a".repeat(64)]])), /missing/);
});

test("version CLI writes GitHub outputs", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "nexu-version-"));
  try {
    const output = path.join(dir, "output");
    fs.writeFileSync(output, "");
    execFileSync(process.execPath, [
      path.join(here, "version.mjs"),
      "tag", "v2026.1219.1",
      "--github-output", output,
    ]);
    assert.equal(fs.readFileSync(output, "utf8"), "version=2026.1219.1\nbuild=254401\ndate=2026-12-19\n");
    const newer = runNode(path.join(here, "version.mjs"), ["is-newer", "v2026.1220.1", "--than", "v2026.1219.1"]);
    assert.equal(newer.status, 0, newer.stderr);
    const older = runNode(path.join(here, "version.mjs"), ["is-newer", "v2026.1219.1", "--than", "v2026.1220.1"]);
    assert.equal(older.status, 1);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

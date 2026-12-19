#!/usr/bin/env node
// Writes the pinned Scoop manifest candidate for a reviewed bucket from
// SHA256SUMS. Scoop owns installs and upgrades (`scoop update nexu`); the app
// disables its own updater when it runs from a Scoop directory.

import fs from "node:fs";
import path from "node:path";
import process from "node:process";
import { pathToFileURL } from "node:url";
import { parseTag, parseVersion } from "./version.mjs";

const REPOSITORY = "4fuu/nexu";

function fail(message) {
  throw new Error(message);
}

function parseArgs(argv) {
  const args = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    const value = argv[i];
    if (value === "--version" || value === "--sums" || value === "--out") {
      if (i + 1 >= argv.length) fail(`${value} needs a value`);
      args[value.slice(2)] = argv[++i];
    } else if (value === "--help" || value === "-h") {
      args.help = true;
    } else if (value.startsWith("--")) {
      fail(`unknown option ${value}`);
    } else {
      args._.push(value);
    }
  }
  return args;
}

function readSums(file) {
  const sums = new Map();
  for (const raw of fs.readFileSync(file, "utf8").split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    const match = /^([0-9a-fA-F]{64})\s+\*?(.+)$/.exec(line);
    if (!match) fail(`invalid SHA256SUMS line: ${JSON.stringify(raw)}`);
    const name = match[2];
    const hash = match[1].toLowerCase();
    if (sums.has(name) && sums.get(name) !== hash) {
      fail(`conflicting checksums for ${name}`);
    }
    sums.set(name, hash);
  }
  return sums;
}

export function scoopManifest(version, sums) {
  const base = `https://github.com/${REPOSITORY}/releases/download/v${version}`;
  const template = (asset) => `https://github.com/${REPOSITORY}/releases/download/v$version/${asset}`;
  const arch = (asset) => {
    const hash = sums.get(asset);
    if (!hash) fail(`SHA256SUMS is missing ${asset}`);
    return {
      url: `${base}/${asset}`,
      hash: `sha256:${hash}`,
      extract_dir: "Nexu",
    };
  };
  return {
    version,
    description: "A cross-platform terminal with sessions, tabs and splits that outlive the window.",
    homepage: `https://github.com/${REPOSITORY}`,
    license: "MIT",
    architecture: {
      "64bit": arch("nexu-windows-x86_64.zip"),
      arm64: arch("nexu-windows-aarch64.zip"),
    },
    bin: [["Nexu.exe", "nexu"]],
    shortcuts: [["Nexu.exe", "Nexu"]],
    checkver: {
      github: `https://github.com/${REPOSITORY}`,
    },
    autoupdate: {
      architecture: {
        "64bit": {
          url: template("nexu-windows-x86_64.zip"),
          extract_dir: "Nexu",
        },
        arm64: {
          url: template("nexu-windows-aarch64.zip"),
          extract_dir: "Nexu",
        },
      },
    },
  };
}

function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.help) {
    process.stdout.write("Usage: scoop.mjs --version YYYY.MDD.N --sums SHA256SUMS [--out nexu.json]\n");
    return;
  }
  if (!args.version) fail("--version is required");
  if (!args.sums) fail("--sums is required");
  const info = args.version.startsWith("v") ? parseTag(args.version) : parseVersion(args.version);
  const sums = readSums(args.sums);
  const manifest = scoopManifest(info.version, sums);
  const json = `${JSON.stringify(manifest, null, 2)}\n`;
  if (args.out) {
    fs.mkdirSync(path.dirname(path.resolve(args.out)), { recursive: true });
    fs.writeFileSync(args.out, json);
    process.stdout.write(`wrote ${args.out}\n`);
  } else {
    process.stdout.write(json);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    main();
  } catch (error) {
    process.stderr.write(`error: ${error.message}\n`);
    process.exit(1);
  }
}

#!/usr/bin/env node
// Injects Nexu's release metadata and update public key into a copy of
// nsh.json at package time. The committed nsh.json stays unconfigured so a
// build without release configuration has updates disabled.

import fs from "node:fs";
import path from "node:path";
import process from "node:process";
import { pathToFileURL } from "node:url";
import { parseVersion, parseTag } from "./version.mjs";
import { validatePublicKey } from "./keys.mjs";

const REPOSITORY = "4fuu/nexu";
const APP_ID = "com.4fuu.nexu";
const APP_NAME = "Nexu";

function fail(message) {
  throw new Error(message);
}

function parseArgs(argv) {
  const args = { _: [] };
  const valued = new Set([
    "--nsh-json",
    "--out",
    "--tag",
    "--version",
    "--build",
    "--public-key",
  ]);
  for (let i = 0; i < argv.length; i++) {
    const value = argv[i];
    if (valued.has(value)) {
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

function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.help) {
    process.stdout.write(
      "Usage: prepare.mjs --tag vYYYY.MDD.N | --version YYYY.MDD.N " +
        "[--build N] [--public-key KEY] [--nsh-json FILE] [--out FILE]\n",
    );
    return;
  }
  if (args.tag && args.version) fail("pass either --tag or --version, not both");
  if (!args.tag && !args.version) fail("pass --tag or --version");
  const info = args.tag ? parseTag(args.tag) : parseVersion(args.version);
  const build = args.build === undefined ? info.build : Number(args.build);
  if (!Number.isInteger(build) || build !== info.build) {
    fail(`build ${args.build} does not match ${info.version}'s monotonic build ${info.build}`);
  }
  const publicKey = validatePublicKey(args["public-key"] ?? process.env.NEXU_UPDATE_PUBLIC_KEY ?? "");
  if (!publicKey) fail("an update public key is required; updates cannot be enabled without one");

  const source = path.resolve(args["nsh-json"] ?? "nsh.json");
  const destination = path.resolve(args.out ?? source);
  const config = JSON.parse(fs.readFileSync(source, "utf8"));
  if (config.name !== APP_NAME) {
    fail(`${source}: expected name ${JSON.stringify(APP_NAME)}, found ${JSON.stringify(config.name)}`);
  }
  if (config.id !== APP_ID) {
    fail(`${source}: expected id ${JSON.stringify(APP_ID)}, found ${JSON.stringify(config.id)}`);
  }
  config.version = info.version;
  config.build = info.build;
  config.updater = { github: REPOSITORY, publicKey };
  fs.mkdirSync(path.dirname(destination), { recursive: true });
  fs.writeFileSync(destination, `${JSON.stringify(config, null, 2)}\n`);
  process.stdout.write(
    `prepared ${APP_ID} ${info.version} build ${info.build} for ${REPOSITORY}\n`,
  );
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    main();
  } catch (error) {
    process.stderr.write(`error: ${error.message}\n`);
    process.exit(1);
  }
}

#!/usr/bin/env node
// Validates NSH Ed25519 update keys (base64, 32 raw bytes) and checks that a
// secret key corresponds to the public key embedded in nsh.json.

import crypto from "node:crypto";
import fs from "node:fs";
import process from "node:process";
import { pathToFileURL } from "node:url";

const PKCS8_ED25519_PREFIX = Buffer.from("302e020100300506032b657004220420", "hex");
const SPKI_ED25519_PREFIX = Buffer.from("302a300506032b6570032100", "hex");

function fail(message) {
  throw new Error(message);
}

export function decodeKey(value, label) {
  if (typeof value !== "string") fail(`${label} must be a base64 string`);
  const text = value.trim();
  if (!text) fail(`${label} is empty`);
  if (/\s/.test(text)) fail(`${label} must be one base64 value`);
  if (text.length !== 44 || !/^[A-Za-z0-9+/]{43}=$/.test(text)) {
    fail(`${label} must be a 32-byte base64 Ed25519 key`);
  }
  const bytes = Buffer.from(text, "base64");
  if (bytes.length !== 32 || bytes.toString("base64") !== text) {
    fail(`${label} must be a 32-byte base64 Ed25519 key`);
  }
  return bytes;
}

export function validatePublicKey(value) {
  return decodeKey(value, "NEXU_UPDATE_PUBLIC_KEY").toString("base64");
}

export function publicFromSecret(secretValue) {
  const secret = decodeKey(secretValue, "NEXU_UPDATE_KEY");
  const privateKey = crypto.createPrivateKey({
    key: Buffer.concat([PKCS8_ED25519_PREFIX, secret]),
    format: "der",
    type: "pkcs8",
  });
  const spki = crypto.createPublicKey(privateKey).export({ format: "der", type: "spki" });
  if (spki.length !== SPKI_ED25519_PREFIX.length + 32 || !spki.subarray(0, SPKI_ED25519_PREFIX.length).equals(SPKI_ED25519_PREFIX)) {
    fail("could not derive the Ed25519 public key");
  }
  return spki.subarray(SPKI_ED25519_PREFIX.length).toString("base64");
}

export function checkKeyPair(publicValue, secretValue) {
  const publicKey = validatePublicKey(publicValue);
  const derived = publicFromSecret(secretValue);
  if (derived !== publicKey) {
    fail("NEXU_UPDATE_PUBLIC_KEY does not match NEXU_UPDATE_KEY");
  }
  return publicKey;
}

function parseArgs(argv) {
  const args = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    const value = argv[i];
    if (value === "--public" || value === "--secret-file" || value === "--secret-env") {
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
  if (args.help || args._.length === 0) {
    process.stdout.write("Usage:\n  keys.mjs validate [--public KEY]\n  keys.mjs check [--public KEY] --secret-file FILE | --secret-env\n");
    return;
  }
  const [command] = args._;
  const publicValue = args.public ?? process.env.NEXU_UPDATE_PUBLIC_KEY ?? "";
  if (command === "validate") {
    const key = validatePublicKey(publicValue);
    process.stdout.write(`${key}\n`);
    return;
  }
  if (command === "check") {
    let secretValue;
    if (args["secret-file"]) {
      secretValue = fs.readFileSync(args["secret-file"], "utf8");
    } else if (args["secret-env"]) {
      secretValue = process.env.NEXU_UPDATE_KEY ?? "";
    } else {
      fail("check needs --secret-file FILE or --secret-env");
    }
    checkKeyPair(publicValue, secretValue);
    process.stdout.write("key pair matches\n");
    return;
  }
  fail(`unknown command ${JSON.stringify(command)}`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    main();
  } catch (error) {
    process.stderr.write(`error: ${error.message}\n`);
    process.exit(1);
  }
}

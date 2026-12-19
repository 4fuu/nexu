#!/usr/bin/env node
// Nexu's release version: vYYYY.MDD.N in the Asia/Hong_Kong calendar, where
// MDD is month * 100 + day (no leading zeros) and N is 1..99 within that day.
// The package build number is monotonic: days since 2020-01-01 * 100 + N.

import fs from "node:fs";
import process from "node:process";
import { pathToFileURL } from "node:url";

export const TIME_ZONE = "Asia/Hong_Kong";
export const EPOCH_DAY = Date.UTC(2020, 0, 1);
export const MAX_BUILD = 0xffffffff;
const DAY_MS = 24 * 60 * 60 * 1000;
const HK_OFFSET_MS = 8 * 60 * 60 * 1000;

function fail(message) {
  throw new Error(message);
}

function isLeapYear(year) {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

function daysInMonth(year, month) {
  return [31, isLeapYear(year) ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month - 1];
}

function checkedDate(year, month, day) {
  if (!Number.isInteger(year) || year < 2020 || year > 9999) {
    fail(`year must be 2020..9999, got ${year}`);
  }
  if (!Number.isInteger(month) || month < 1 || month > 12) {
    fail(`month must be 1..12, got ${month}`);
  }
  const limit = daysInMonth(year, month);
  if (!Number.isInteger(day) || day < 1 || day > limit) {
    fail(`${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")} is not a calendar date`);
  }
  const utc = Date.UTC(year, month - 1, day);
  const date = new Date(utc);
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) {
    fail(`invalid date ${year}-${month}-${day}`);
  }
  const days = Math.floor((utc - EPOCH_DAY) / DAY_MS);
  return { days, date: `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}` };
}

/** The Hong Kong calendar date of `now` (Hong Kong has no daylight saving). */
export function hongKongDate(now = new Date()) {
  const shifted = new Date(now.getTime() + HK_OFFSET_MS);
  return {
    year: shifted.getUTCFullYear(),
    month: shifted.getUTCMonth() + 1,
    day: shifted.getUTCDate(),
    date: `${shifted.getUTCFullYear()}-${String(shifted.getUTCMonth() + 1).padStart(2, "0")}-${String(shifted.getUTCDate()).padStart(2, "0")}`,
  };
}

/** Parses a version without its `v` tag prefix. */
export function parseVersion(version) {
  if (typeof version !== "string") fail("version must be a string");
  const match = /^(\d{4})\.([1-9]\d{0,3})\.([1-9]\d?)$/.exec(version);
  if (!match) {
    fail(`version ${JSON.stringify(version)} must be YYYY.MDD.N (for example 2026.1219.1, N 1..99, no leading zeros)`);
  }
  const year = Number(match[1]);
  const mdd = Number(match[2]);
  const n = Number(match[3]);
  if (n < 1 || n > 99) fail(`within-day number N must be 1..99, got ${n}`);
  const month = Math.floor(mdd / 100);
  const day = mdd % 100;
  const { days, date } = checkedDate(year, month, day);
  const build = days * 100 + n;
  if (!Number.isSafeInteger(build) || build > MAX_BUILD) {
    fail(`build ${build} is outside 1..${MAX_BUILD}`);
  }
  return { version: `${year}.${mdd}.${n}`, year, mdd, month, day, n, date, build };
}

/** Parses a release tag such as v2026.1219.1. */
export function parseTag(tag) {
  if (typeof tag !== "string" || !tag.startsWith("v")) {
    fail(`tag ${JSON.stringify(tag)} must start with v`);
  }
  return { ...parseVersion(tag.slice(1)), tag };
}

/** Builds the version for a Hong Kong calendar date and within-day number N. */
export function versionFromDate(dateText, n) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateText);
  if (!match) fail(`date ${JSON.stringify(dateText)} must be YYYY-MM-DD`);
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  checkedDate(year, month, day);
  const mdd = month * 100 + day;
  return parseVersion(`${year}.${mdd}.${n}`);
}

/** Compares two release tags/versions, including old semver tags, numerically. */
export function compareVersions(a, b) {
  const parts = (value) => {
    const match = /^v?(\d+)\.(\d+)\.(\d+)(?:[-+].*)?$/.exec(String(value));
    if (!match) fail(`cannot compare version ${JSON.stringify(value)}`);
    return [Number(match[1]), Number(match[2]), Number(match[3])];
  };
  const left = parts(a);
  const right = parts(b);
  for (let i = 0; i < 3; i++) {
    if (left[i] !== right[i]) return left[i] < right[i] ? -1 : 1;
  }
  return 0;
}

function parseArgs(argv) {
  const args = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    const value = argv[i];
    if (value === "--github-output" || value === "--n" || value === "--than" || value === "--field") {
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

function writeGithubOutput(file, info) {
  fs.appendFileSync(file, `version=${info.version}\nbuild=${info.build}\ndate=${info.date}\n`);
}

function print(info, args) {
  if (args["github-output"]) {
    writeGithubOutput(args["github-output"], info);
    return;
  }
  const field = args.field;
  if (field && field !== "json") {
    if (!(field in info)) fail(`unknown field ${field}`);
    process.stdout.write(`${info[field]}\n`);
    return;
  }
  process.stdout.write(`${JSON.stringify(info)}\n`);
}

function usage() {
  return [
    "Usage:",
    "  version.mjs tag <vYYYY.MDD.N> [--github-output FILE] [--field version|build|date|json]",
    "  version.mjs version <YYYY.MDD.N> [--github-output FILE] [--field version|build|date|json]",
    "  version.mjs date <YYYY-MM-DD> --n <1..99> [--github-output FILE] [--field version|build|date|json]",
    "  version.mjs is-newer <candidate> --than <existing>",
  ].join("\n");
}

function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.help || args._.length === 0) {
    process.stdout.write(`${usage()}\n`);
    return;
  }
  const [command, value] = args._;
  let info;
  switch (command) {
    case "tag":
      info = parseTag(value);
      break;
    case "version":
      info = parseVersion(value);
      break;
    case "date":
      if (args.n === undefined) fail("date needs --n <1..99>");
      info = versionFromDate(value, Number(args.n));
      break;
    case "is-newer": {
      if (!args.than) fail("is-newer needs --than <existing>");
      const diff = compareVersions(value, args.than);
      process.exit(diff > 0 ? 0 : 1);
      break;
    }
    default:
      fail(`unknown command ${JSON.stringify(command)}`);
  }
  print(info, args);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    main();
  } catch (error) {
    process.stderr.write(`error: ${error.message}\n`);
    process.exit(1);
  }
}

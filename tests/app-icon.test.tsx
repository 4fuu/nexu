// Settings ▸ General ▸ App Icon: every colorway has its platform PNGs, the
// picker saves and checks the choice, and the running app gets the matching
// bytes (full-bleed on Windows, Dock-inset on macOS).
//
//   NEXU_HOME=<temp dir> NEXU_NO_DAEMON=1 nsh test tests/app-icon.test.tsx
//
// Headless only: Nex.setAppIcon is stubbed so the test can inspect the PNG
// bytes the running app sends for Windows and macOS.

import { expect, open, test } from "nsh/test";
import { APP_ICONS, DEFAULT_APP_ICON } from "../src/state/appIcon";
import packaged from "../assets/icon/icon.png";
import packagedMac from "../assets/icon/icon-macos.png";
import blueBlack from "../assets/icon/variants/blue-black.png";
import purpleGraphiteMac from "../assets/icon/variants/purple-graphite-macos.png";

type Asset = { url: string };

async function readAsset(asset: Asset): Promise<Uint8Array> {
  const response = await fetch(asset.url);
  if (!response.ok) throw new Error(`cannot read ${asset.url}: ${response.status}`);
  return new Uint8Array(await response.arrayBuffer());
}

function pngSize(bytes: Uint8Array): { width: number; height: number } {
  const signature = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  if (bytes.length < 24 || signature.some((b, i) => bytes[i] !== b)) throw new Error("not a PNG");
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  return { width: view.getUint32(16), height: view.getUint32(20) };
}

function digest(bytes: Uint8Array): number {
  let hash = 2166136261;
  for (const byte of bytes) {
    hash ^= byte;
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

// Module stand-ins receive arguments across a JSON boundary.
function iconBytes(value: unknown): Uint8Array {
  if (value instanceof Uint8Array) return value;
  if (Array.isArray(value)) return Uint8Array.from(value as number[]);
  if (value && typeof value === "object") {
    const record = value as Record<string, number>;
    const keys = Object.keys(record)
      .filter((key) => /^\d+$/.test(key))
      .sort((a, b) => Number(a) - Number(b));
    if (keys.length > 0) return Uint8Array.from(keys, (key) => record[key] ?? 0);
  }
  throw new Error("Nex.setAppIcon did not receive PNG bytes");
}

test("every colorway has 256 px full-bleed and 512 px Dock PNGs, and the packaged default is 1024 px", async () => {
  expect(APP_ICONS.map((icon) => icon.id)).toEqual([
    "green-graphite",
    "green-black",
    "green-white",
    "blue-black",
    "blue-graphite",
    "blue-white",
    "purple-black",
    "purple-graphite",
    "purple-white",
    "red-black",
    "red-graphite",
    "red-white",
    "amber-black",
    "amber-graphite",
    "amber-white",
  ]);
  expect(DEFAULT_APP_ICON).toBe("green-graphite");

  for (const icon of APP_ICONS) {
    expect(pngSize(await readAsset(icon.image))).toEqual({ width: 256, height: 256 });
    expect(pngSize(await readAsset(icon.dock))).toEqual({ width: 512, height: 512 });
  }
  expect(pngSize(await readAsset(packaged))).toEqual({ width: 1024, height: 1024 });
  expect(pngSize(await readAsset(packagedMac))).toEqual({ width: 1024, height: 1024 });
});

test("Picking an icon checks it, saves it, and applies its full-bleed PNG at runtime", async () => {
  const applied: unknown[] = [];
  const app = await open("../App.tsx", {
    platform: "windows",
    width: 1200,
    height: 720,
    storage: { "nexu.settings.v1": JSON.stringify({ onboarded: true, revision: 7, appIcon: "green-black" }) },
    modules: { "nex-native": { "Nex.setAppIcon": async (png: unknown) => void applied.push(png) } },
  });
  await app.waitFor("id:toolbar-palette", { timeout: 20000 });
  await app.press("id:toolbar-palette");
  await app.type("id:palette-input", "settings");
  await app.press("id:palette-row-app.settings");
  await app.waitFor("id:settings-nav-general", { timeout: 10000 });
  await app.press("id:settings-nav-general");
  await app.waitFor("id:app-icon-picker", { timeout: 10000 });

  // All fifteen colorways are offered; the old saved Green Black migrates to
  // the packed default, so no runtime call is needed before a new pick.
  for (const icon of APP_ICONS) expect(app.count(`id:app-icon-${icon.id}`)).toBe(1);
  expect(app.count("id:app-icon-picker")).toBe(1);
  expect(app.accessibility("id:app-icon-green-graphite")?.checked).toBe("true");
  expect(app.shows("label:Nexu")).toBe(true);
  expect(applied.length).toBe(0);

  await app.press("id:app-icon-blue-black");
  await app.waitUntil(() => app.accessibility("id:app-icon-blue-black")?.checked === "true", { timeout: 5000 });
  expect(app.accessibility("id:app-icon-green-graphite")?.checked).toBe("false");
  await app.waitUntil(() => JSON.parse(app.storage()["nexu.settings.v1"] ?? "{}").appIcon === "blue-black", { timeout: 5000 });
  await app.waitUntil(() => applied.length > 0, { timeout: 5000 });
  const runtime = iconBytes(applied[applied.length - 1]);
  expect(pngSize(runtime)).toEqual({ width: 256, height: 256 });
  expect(digest(runtime)).toBe(digest(await readAsset(blueBlack)));
  app.dispose();
});

test("A saved colorway applies its Dock PNG at launch on macOS", async () => {
  const applied: unknown[] = [];
  const app = await open("../App.tsx", {
    platform: "macos",
    width: 1200,
    height: 720,
    storage: { "nexu.settings.v1": JSON.stringify({ onboarded: true, revision: 8, appIcon: "purple-graphite" }) },
    modules: { "nex-native": { "Nex.setAppIcon": async (png: unknown) => void applied.push(png) } },
  });
  await app.waitFor("id:toolbar-palette", { timeout: 20000 });
  await app.waitUntil(() => applied.length > 0, { timeout: 5000 });
  const runtime = iconBytes(applied[applied.length - 1]);
  expect(pngSize(runtime)).toEqual({ width: 512, height: 512 });
  expect(digest(runtime)).toBe(digest(await readAsset(purpleGraphiteMac)));
  app.dispose();
});

import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';

const site = 'https://4fuu.github.io/nexu';

test('both languages load without errors, link to each other and name their own address', async ({ page }) => {
  const errors: string[] = [];
  const forbidden: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
  page.on('response', response => { if (response.status() >= 400) errors.push(response.url()); });
  page.on('request', request => {
    const url = request.url();
    if (/nsmetry/i.test(url) || url.startsWith('https://huacnlee.github.io/nex/')) forbidden.push(url);
  });
  await page.goto('./');
  const html = await page.content();
  expect(html).not.toContain('nsmetry');
  expect(html).not.toContain('huacnlee.github.io/nex');
  await expect(page).toHaveTitle('Nexu: A cross-platform terminal');
  await expect(page.locator('.brand .sr-only')).toHaveText('Nexu');
  await expect(page.locator('.hero-text p').last()).toHaveText('On Windows, Glass lets you adjust the window tint and terminal background opacity separately.');
  await expect(page.locator('.hero-text a')).toHaveCount(0);
  await expect(page.locator('.upstream')).toContainText('Nexu is an independent fork of Nex. Nex was created by Jason Lee, who is the author of Nex, not Nexu. Nex is an open-source clone of Rex, built to try out what NSH can do.');
  await expect(page.locator('.upstream a[href="https://www.superlogical.com/rex"]')).toHaveCount(1);
  await expect(page.locator('.upstream a[href="https://nsh.dev"]')).toHaveCount(1);
  await expect(page.locator('.shots-note')).toHaveText('Interface examples from upstream Nex.');
  const alts = await page.locator('.shot img').evaluateAll(images => images.map(image => image.getAttribute('alt') ?? ''));
  expect(alts).toHaveLength(4);
  for (const alt of alts) {
    expect(alt).toContain('Upstream Nex interface example');
    expect(alt).not.toContain('Nexu');
  }
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', `${site}/`);
  await expect(page.locator('meta[property="og:image"]')).toHaveAttribute('content', `${site}/og.png`);
  const icon = page.locator('.brand img');
  await expect.poll(() => icon.evaluate((image: HTMLImageElement) => `${image.naturalWidth}x${image.naturalHeight}`)).toBe('256x256');
  expect((await page.request.get('/nexu/og.png')).ok()).toBe(true);
  await expect(page.locator('a[href*="github.com/sponsors"]')).toHaveCount(0);
  await expect(page.locator('a[href="https://github.com/huacnlee/nex"]')).toHaveCount(1);
  await expect(page.locator('footer')).toContainText('MIT License');
  await page.getByRole('link', { name: '中文' }).click();
  await expect(page.locator('html')).toHaveAttribute('lang', 'zh-CN');
  await expect(page.locator('.hero-text p').last()).toHaveText('在 Windows 上，Glass 可分别调节窗口底色和终端背景不透明度。');
  await expect(page.locator('.hero-text a')).toHaveCount(0);
  await expect(page.locator('.upstream')).toContainText('Nexu 是 Nex 的独立分支。Nex 由 Jason Lee 创建，他是 Nex 的作者，而非 Nexu 的作者。Nex 是 Rex 的开源克隆版本，用于实验 NSH 的能力。');
  await expect(page.locator('.upstream a[href="https://www.superlogical.com/rex"]')).toHaveCount(1);
  await expect(page.locator('.upstream a[href="https://nsh.dev"]')).toHaveCount(1);
  await expect(page.locator('.shots-note')).toHaveText('界面示例来自上游 Nex。');
  const zhAlts = await page.locator('.shot img').evaluateAll(images => images.map(image => image.getAttribute('alt') ?? ''));
  expect(zhAlts).toHaveLength(4);
  for (const alt of zhAlts) {
    expect(alt).toContain('上游 Nex 界面示例');
    expect(alt).not.toContain('Nexu');
  }
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', `${site}/zh-CN/`);
  await expect(page.locator('footer')).toContainText('MIT 许可');
  expect(errors).toEqual([]);
  expect(forbidden).toEqual([]);
});

test('the site serves the repository installers', async ({ page }) => {
  for (const file of ['install.sh', 'install.ps1']) {
    const response = await page.request.get(`/nexu/${file}`);
    expect(response.ok()).toBe(true);
    const body = await response.text();
    expect(body).toBe(readFileSync(new URL(`../../${file}`, import.meta.url), 'utf8'));
    // Pages serves .ps1 without a charset, so Windows PowerShell would misread other bytes.
    if (file.endsWith('.ps1')) expect(body).toMatch(/^[\x00-\x7f]*$/);
  }
});

test('the install commands target this site, a tab per system, and copy without analytics', async ({ page }) => {
  await page.goto('./');
  await expect(page.locator('script[src*="nsmetry"]')).toHaveCount(0);
  await expect(page.locator('a[href="https://github.com/4fuu/nexu"]')).toHaveCount(1);
  await page.getByRole('tab', { name: 'macOS' }).click();
  await expect(page.locator('#command-macos')).toHaveText(`curl -fsSL ${site}/install.sh | sh`);
  await expect(page.locator('#panel-macos a')).toHaveAttribute('href', 'https://github.com/4fuu/nexu/blob/main/install.sh');
  await page.getByRole('tab', { name: 'macOS' }).press('ArrowRight');
  await expect(page.getByRole('tab', { name: 'Windows' })).toBeFocused();
  await expect(page.locator('#command-windows')).toHaveText(`irm ${site}/install.ps1 | iex`);
  await expect(page.locator('#panel-windows a')).toHaveAttribute('href', 'https://github.com/4fuu/nexu/blob/main/install.ps1');
  await expect(page.locator('#command-macos')).toBeHidden();
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.getByRole('button', { name: 'Copy' }).click();
  await expect(page.getByRole('button', { name: 'Copied' })).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(`irm ${site}/install.ps1 | iex`);
  await page.getByRole('tab', { name: 'Linux' }).click();
  await expect(page.locator('#command-linux')).toHaveText(`curl -fsSL ${site}/install.sh | sh`);
});

test('the screenshots load at their declared sizes', async ({ page }) => {
  await page.goto('./');
  for (const name of ['Sidebar', 'Toolbar', 'Compact', 'Palette']) {
    await page.getByRole('tab', { name, exact: true }).click();
    const image = page.locator('.shot img:visible');
    await expect(image).toHaveCount(1);
    await expect.poll(() => image.evaluate((e: HTMLImageElement) => `${e.naturalWidth}x${e.naturalHeight}`))
      .toBe(`${await image.getAttribute('width')}x${await image.getAttribute('height')}`);
  }
});

test('the theme is remembered, and nothing overflows a phone', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto('./zh-CN/');
  const before = await page.locator('html').getAttribute('data-theme');
  await page.locator('#theme-toggle').click();
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-theme', before === 'dark' ? 'light' : 'dark');
  for (const path of ['./', './zh-CN/']) {
    await page.goto(path);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
  }
});

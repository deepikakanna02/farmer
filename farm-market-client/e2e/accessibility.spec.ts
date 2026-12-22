import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { openAs, type RoleName } from './helpers';

const PAGES: Record<RoleName, string[]> = {
  Farmer: ['/home', '/market', '/create-ad', '/my-offers', '/orders', '/chats', '/jobs'],
  Buyer: ['/home', '/market', '/my-offers', '/orders', '/jobs'],
  Representative: ['/home', '/market', '/jobs'],
};

async function check(page: Page, name: string) {
  await expect(page.getByRole('heading').first()).toBeVisible();
  await expect(page.locator('.skeleton')).toHaveCount(0);
  await page.waitForTimeout(500);
  const { violations } = await new AxeBuilder({ page }).analyze();
  expect.soft(violations.map((v) => `${v.id}: ${v.nodes[0].html}`), name).toEqual([]);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect.soft(overflow, `${name} scrolls sideways`).toBeLessThanOrEqual(0);
}

// These only read, so they can run side by side.
test.describe.configure({ mode: 'parallel' });

test('public pages', async ({ page }) => {
  for (const url of ['/', '/login', '/register', '/forgot-password', '/reset-password/x', '/nope']) {
    await page.goto(url);
    await check(page, url);
  }
});

test('front page, after scrolling through all of it', async ({ page }) => {
  await page.goto('/');
  await page.mouse.move(400, 400);
  const height = await page.evaluate(() => document.documentElement.scrollHeight);
  for (let y = 0; y < height; y += 500) {
    await page.mouse.wheel(0, 500);
    await page.waitForTimeout(120);
  }
  await expect(page.locator('.pour-reel.is-moving')).toBeAttached();
  await page.waitForTimeout(800);
  await check(page, '/ scrolled');
});

for (const role of Object.keys(PAGES) as RoleName[]) {
  for (const width of [1280, 390]) {
    test(`${role} pages at ${width} px`, async ({ browser }) => {
      const { page } = await openAs(browser, role);
      await page.setViewportSize({ width, height: 800 });
      for (const url of PAGES[role]) {
        await page.goto(url);
        await check(page, url);
      }
      await page.goto('/market');
      await page.locator('.listing a').first().click();
      await check(page, 'a listing');
      await page.goto('/chats');
      const chat = page.locator('.chat-list li a').first();
      if (role !== 'Representative') { await chat.click(); await check(page, 'a chat'); }
    });
  }
}

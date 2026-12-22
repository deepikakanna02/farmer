import { expect, type Browser, type Page } from '@playwright/test';

export type RoleName = 'Farmer' | 'Buyer' | 'Representative';

/** Opens a separate browser session, logged in to a demo account. */
export async function openAs(browser: Browser, role: RoleName) {
  const page = await (await browser.newContext()).newPage();
  const problems: string[] = [];
  page.on('pageerror', (e) => problems.push(e.message));
  await page.goto('/login');
  await page.getByRole('button', { name: role }).click();
  await expect(page.getByRole('heading', { name: /^Hello/ })).toBeVisible({ timeout: 55_000 });
  return { page, problems };
}

export const go = (page: Page, name: string) => page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name }).click();

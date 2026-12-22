import { expect, test } from '@playwright/test';
import { go, openAs } from './helpers';

const PHOTO = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');

test('a crop goes from listing to delivery between three people, live', async ({ browser }) => {
  const [farmer, rep, buyer] = await Promise.all([openAs(browser, 'Farmer'), openAs(browser, 'Representative'), openAs(browser, 'Buyer')]);
  const crop = `Okra ${Date.now().toString(36)}`;

  await test.step('the farmer lists it with a photo', async () => {
    const { page } = farmer;
    await page.getByRole('link', { name: 'List a crop' }).click();
    await page.getByLabel('Crop', { exact: true }).fill(crop);
    await page.getByLabel('Quantity').fill('500');
    await page.getByLabel('Price per kg').fill('30');
    await page.getByLabel('Harvest date').fill('2027-01-15');
    for (const field of ['Village', 'District', 'State']) await page.getByLabel(field).fill('Kolar');
    await page.getByLabel('Description').fill('Tender, 8 to 10 cm, packed in 5 kg boxes');
    await page.locator('input[type=file]').setInputFiles({ name: 'okra.png', mimeType: 'image/png', buffer: PHOTO });
    await page.getByRole('button', { name: 'Post listing' }).click();
    await expect(page.getByRole('heading', { name: crop })).toBeVisible();
    const photo = page.getByAltText(`${crop}, photo from the farmer`);
    await expect.poll(() => photo.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBe(1);
  });

  await test.step('the representative verifies it and the farmer sees that at once', async () => {
    await go(rep.page, 'Listings');
    await rep.page.getByPlaceholder('Crop or place').fill(crop);
    await rep.page.getByRole('link', { name: crop }).click();
    await rep.page.getByRole('button', { name: 'Verify' }).click();
    await expect(farmer.page.locator('.badge', { hasText: 'Verified' })).toBeVisible();
    await expect(farmer.page.getByRole('button', { name: /^Notifications, \d+ unread/ })).toBeVisible();
  });

  await test.step('the buyer finds it and bids', async () => {
    await go(buyer.page, 'Market');
    await buyer.page.getByPlaceholder('Crop or place').fill(crop);
    await buyer.page.getByRole('link', { name: crop }).click();
    await buyer.page.getByLabel('Quantity').fill('200');
    await buyer.page.getByLabel('Your price per kg').fill('24');
    await expect(buyer.page.getByText('Total ₹4,800').first()).toBeVisible();
    await buyer.page.getByRole('button', { name: 'Send offer' }).click();
    await expect(buyer.page.getByText('You have an open offer on this crop.')).toBeVisible();
  });

  const offer = (page: typeof farmer.page) => page.locator('article.offer', { hasText: crop });
  await test.step('the farmer counters and the buyer sees it without a reload', async () => {
    await go(buyer.page, 'Offers');
    await go(farmer.page, 'Offers');
    await offer(farmer.page).getByRole('button', { name: 'Counter' }).click();
    await farmer.page.getByRole('dialog').getByLabel('Price per kg').fill('27');
    await farmer.page.getByRole('button', { name: 'Send counter-offer' }).click();
    await expect(offer(buyer.page).getByText('₹27/kg')).toBeVisible();
    await offer(buyer.page).getByRole('button', { name: 'Accept' }).click();
    await expect(buyer.page.getByText('Deal made.')).toBeVisible();
  });

  const order = (page: typeof farmer.page) => page.locator('article.order', { hasText: crop });
  await test.step('the order moves to delivered on both screens', async () => {
    await go(buyer.page, 'Orders');
    await go(farmer.page, 'Orders');
    await expect(order(farmer.page).getByText('₹5,400')).toBeVisible();
    await order(farmer.page).getByRole('button', { name: 'Mark as dispatched' }).click();
    await order(buyer.page).getByRole('button', { name: 'I received it' }).click();
    await expect(order(farmer.page).locator('[aria-current=step]')).toHaveText('Delivered');
  });

  await test.step('they chat about it', async () => {
    await order(buyer.page).getByRole('button', { name: 'Chat' }).click();
    await order(farmer.page).getByRole('button', { name: 'Chat' }).click();
    const text = `Thank you, ${crop} arrived fresh`;
    await expect(farmer.page.getByText('No messages yet. Say what')).toBeVisible();
    await buyer.page.getByRole('textbox', { name: 'Message' }).fill(text);
    await buyer.page.keyboard.press('Enter');
    await expect(farmer.page.getByRole('log').getByText(text)).toHaveCount(1);
    await expect(buyer.page.getByRole('log').getByText(text)).toHaveCount(1);
  });

  for (const { problems } of [farmer, rep, buyer]) expect(problems).toEqual([]);
});

test('jobs: post, apply, and answer the applicant', async ({ browser }) => {
  const [rep, buyer] = await Promise.all([openAs(browser, 'Representative'), openAs(browser, 'Buyer')]);
  const title = `Packer ${Date.now().toString(36)}`;
  await go(rep.page, 'Jobs');
  await rep.page.getByRole('button', { name: 'Post a job' }).click();
  await rep.page.getByLabel('Job title').fill(title);
  await rep.page.getByLabel('Company').fill('Test packers');
  await rep.page.getByLabel('Pay').fill('₹700 a day');
  await rep.page.getByLabel('Description').fill('Pack crates');
  await rep.page.getByRole('button', { name: 'Post job' }).click();
  const job = (page: typeof rep.page) => page.locator('.jobs > li', { hasText: title });
  await expect(job(rep.page)).toBeVisible();
  await go(buyer.page, 'Jobs');
  await job(buyer.page).getByRole('button', { name: 'Apply' }).click();
  await expect(job(buyer.page).getByText('Applied')).toBeVisible();
  await job(rep.page).getByRole('button', { name: 'Applicants' }).click();
  await rep.page.getByRole('dialog').getByRole('combobox').selectOption('accepted');
  await expect(job(buyer.page).getByText('Accepted')).toBeVisible();
});

test('a listing sent back tells the farmer why', async ({ browser }) => {
  const { page } = await openAs(browser, 'Farmer');
  await go(page, 'My crops');
  await page.getByRole('button', { name: 'Sent back' }).click();
  await page.getByRole('link', { name: /Pomegranate/ }).click();
  await expect(page.getByRole('alert')).toContainText('harvest grade');
});

test('a listing clicked straight after typing opens, and the search does not pull it back', async ({ browser }) => {
  const { page } = await openAs(browser, 'Buyer');
  // A slow connection: the page to open arrives after the search would have fired.
  await page.route(/AdDetailsPage/, async (route) => { await new Promise((done) => { setTimeout(done, 800); }); await route.continue(); });
  await go(page, 'Market');
  const card = page.locator('.listing a').first();
  await card.waitFor();
  await page.getByPlaceholder('Crop or place').fill('Tomato');
  await card.dispatchEvent('click');
  await expect(page.getByRole('heading', { name: 'Make an offer' }).or(page.getByText('You have an open offer on this crop.'))).toBeVisible();
  await expect(page).toHaveURL(/\/ads\//);
});

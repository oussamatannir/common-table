import { expect, test, type Page } from '@playwright/test';
import { heading, shared, visit } from './helpers.ts';

const t = shared();
const LINA = 'dietitian/clients/5';
const NOTE = 'No onion, please';

const meal = (page: Page, name: string) => page.locator('button.meal', { hasText: name });
const nextDay = (page: Page) => page.getByRole('button', { name: 'Next day', exact: true });

/** Chooses a meal time once the day's tickets are in: the counts arriving move the buttons. */
async function service(page: Page, slot: 'Lunch' | 'Dinner') {
  await expect(page.locator('.service .tally')).toBeVisible();
  await page.getByRole('radio', { name: new RegExp(`^${slot}`) }).check();
}

/** Grams or millilitres in store, as the kitchen's stock screen shows them. */
async function inStore(page: Page, ingredient: string) {
  await visit(page, 'kitchen/stock', 'Stock');
  const rest = page.getByRole('button', { name: /^Show the other/ });
  const line = page.locator('.level', { has: page.locator('strong', { hasText: new RegExp(`^${ingredient}$`, 'i') }) });
  await expect(page.locator('.level').first()).toBeVisible();
  if (await rest.isVisible()) await rest.click();
  return Number((await line.locator('.figures b').innerText()).replaceAll(',', ''));
}

test('picking a seat: Maya starts on the open plate once, then on Today', async () => {
  const { page } = t;
  await page.getByRole('button', { name: 'Sit as Maya' }).click();
  await expect(heading(page, /Lina Farah/)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Three things to try' })).toBeVisible();
  await page.getByRole('link', { name: 'Common Table' }).click();
  await page.getByRole('button', { name: 'Sit as Maya' }).click();
  await expect(heading(page, /^Today/)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Three things to try' })).toBeHidden();
});

test('the database refuses a tree nut for Lina, and takes a safe meal', async () => {
  const { page } = t;
  await visit(page, LINA, /Lina Farah/);
  await meal(page, 'Walnut pesto pasta').click();
  await expect(page.getByText('Walnut pesto pasta contains walnuts. Lina Farah is allergic to tree nuts.')).toBeVisible();
  await meal(page, 'Lentil and vegetable soup').click();
  await expect(page.getByText('The kitchen has it')).toBeVisible();
});

test('the kitchen sees that meal, and cooking takes from stock', async () => {
  const { page } = t;
  await visit(page, 'kitchen/service', 'Service');
  const today = (await page.locator('.topbar .demo-day').textContent())!;
  const later = page.getByRole('button', { name: 'Next day of tickets' });
  // the demo starts on a Wednesday, so Sunday is four days on
  for (let i = 0; i < 4; i++) await later.click();
  await service(page, 'Dinner');
  await expect(page.getByRole('listitem').filter({ hasText: 'Lentil and vegetable soup' }).filter({ hasText: 'Lina Farah' }).first()).toBeVisible();

  await page.getByRole('button', { name: 'Back to today' }).click();
  await expect(page.locator('.topbar .demo-day')).toHaveText(today);
  await service(page, 'Lunch');
  const ticket = page.getByRole('region', { name: 'To cook' }).locator('.ticket:not(.is-short)').first();
  const line = ticket.locator('.amounts li').first();
  const ingredient = (await line.locator('span').textContent())!;
  const needs = Number((await line.locator('b').innerText()).split(' ')[0]!.replaceAll(',', ''));
  const id = await ticket.getAttribute('data-ticket');

  const before = await inStore(page, ingredient);
  await visit(page, 'kitchen/service', 'Service');
  await service(page, 'Lunch');
  await page.locator(`[data-ticket="${id}"]`).getByRole('button', { name: /^Start cooking/ }).click();
  await expect(page.getByText('Taken out of stock')).toBeVisible();
  expect(await inStore(page, ingredient)).toBe(before - needs);
});

test('the client leaves a note, skips, takes it back and swaps', async () => {
  const { page } = t;
  await visit(page, 'client/week', /^Today/);
  const dinner = page.locator('.places > li').nth(2);
  await dinner.getByRole('button', { name: /(Add a|Edit) note/ }).click();
  await page.getByLabel('Note for the kitchen').fill(NOTE);
  await page.getByRole('button', { name: 'Save note' }).click();
  await expect(page.getByText('Note sent to the kitchen')).toBeVisible();

  await page.getByRole('button', { name: 'Skip dinner' }).click();
  await expect(dinner.locator('.status')).toHaveText('Skipped');
  const undo = page.getByRole('button', { name: 'Undo skip dinner' });
  await expect(undo).toBeFocused();
  await undo.click();
  await expect(dinner.locator('.status')).toHaveText('Not started yet');
  await expect(dinner).toContainText(NOTE);

  // the notice offers the same way back
  await page.getByRole('button', { name: 'Skip dinner' }).click();
  await page.getByRole('button', { name: 'Undo', exact: true }).click();
  await expect(dinner.locator('.status')).toHaveText('Not started yet');

  const before = await dinner.locator('h2').innerText();
  await page.getByRole('button', { name: 'Swap dinner' }).click();
  const choice = page.getByRole('dialog').locator('.swaps button').first();
  const name = await choice.locator('b').innerText();
  await choice.click();
  await expect(page.getByText(`Swapped to ${name}`)).toBeVisible();
  await expect(dinner.locator('h2')).toHaveText(name);
  expect(name).not.toBe(before);
});

test('a visit request from the client is accepted by the dietitian', async () => {
  const { page } = t;
  await visit(page, 'client/dietitian', 'Maya Haddad');
  await page.getByRole('group', { name: 'Day' }).getByRole('button').nth(4).click();
  await page.getByRole('group', { name: /^Free times/ }).getByRole('button').first().click();
  await page.getByRole('button', { name: /^Ask for/ }).click();
  await page.getByRole('button', { name: 'See it as Maya' }).click();
  await expect(heading(page, /^Today/)).toBeVisible();
  await page.getByRole('button', { name: 'Accept Lina Farah' }).click();
  await expect(page.getByText('Visit accepted')).toBeVisible();
  await visit(page, 'client/dietitian', 'Maya Haddad');
  await expect(page.getByRole('region', { name: 'Your visits' })).toContainText('Confirmed');
  await expect(page.getByRole('region', { name: 'Your visits' })).not.toContainText('Waiting for an answer');
});

test('messages travel both ways, and a reload keeps them', async () => {
  const { page } = t;
  await visit(page, 'client/dietitian', 'Maya Haddad');
  await page.getByLabel('Message to Maya').fill('Can Friday be lighter?');
  await page.getByRole('button', { name: 'Send' }).click();
  await expect(page.getByRole('list', { name: /^Messages with/ })).toContainText('Can Friday be lighter?');

  await visit(page, LINA, /Lina Farah/);
  await page.getByRole('button', { name: 'Messages' }).click();
  const drawer = page.getByRole('dialog');
  await expect(drawer).toContainText('Can Friday be lighter?');
  await drawer.getByLabel('Message to Lina').fill('Yes, I will change it.');
  await drawer.getByRole('button', { name: 'Send' }).click();
  await expect(drawer.getByRole('list', { name: /^Messages with/ })).toContainText('Yes, I will change it.');
  await drawer.getByRole('button', { name: 'Close' }).click();

  await visit(page, 'client/dietitian', 'Maya Haddad');
  await page.reload();
  await expect(page.getByRole('list', { name: /^Messages with/ })).toContainText('Yes, I will change it.', { timeout: 30_000 });
  await visit(page, 'client/week', /^Today/);
  await expect(page.locator('.places > li').nth(2)).toContainText('kcal');
});

test('Next day works across the change of week', async () => {
  const { page } = t;
  await visit(page, 'client/week', /^Today/);
  const day = page.locator('.topbar .demo-day');
  for (let i = 0; i < 5; i++) {
    const was = await day.innerText();
    await nextDay(page).click();
    await expect(day).not.toHaveText(was);
  }
  await expect(day).toContainText('Mon');
  await expect(heading(page, 'Today, Monday')).toBeVisible();
  await expect(page.getByRole('navigation', { name: 'Days this week' }).getByRole('button')).toHaveCount(7);
  await visit(page, 'dietitian/today', 'Today, Monday');
  await visit(page, LINA, /Lina Farah/);
  await visit(page, 'kitchen/service', 'Service');
});

test('a second tab is stopped, and can take over', async () => {
  const { page, context } = t;
  const second = await context.newPage();
  await second.goto('./');
  await expect(heading(second, 'Common Table is open in another tab')).toBeVisible({ timeout: 30_000 });
  await second.getByRole('button', { name: 'Use it here' }).click();
  await expect(second.getByRole('button', { name: 'Next day', exact: true })).toBeVisible({ timeout: 45_000 });
  await expect(heading(page, 'Common Table is open in another tab')).toBeVisible();
  await page.getByRole('button', { name: 'Use it here' }).click();
  await expect(nextDay(page)).toBeVisible({ timeout: 45_000 });
  await second.close();
});

test('Start over puts the demo back', async () => {
  const { page } = t;
  await visit(page, 'client/dietitian', 'Maya Haddad');
  await page.getByRole('button', { name: 'More' }).click();
  await page.getByRole('button', { name: 'Start over' }).click();
  await page.getByRole('button', { name: 'Erase and start over' }).click();
  await expect(heading(page, 'Three people, one table')).toBeVisible({ timeout: 45_000 });
  await page.getByRole('button', { name: 'Sit as Maya' }).click();
  await expect(heading(page, /Lina Farah/)).toBeVisible();
  await expect(page.locator('.topbar .demo-day')).toContainText('Wed');
  await page.getByRole('button', { name: 'Messages' }).click();
  await expect(page.getByRole('dialog')).toContainText('The salmon last week was lovely.');
  await expect(page.getByRole('dialog')).not.toContainText('Can Friday be lighter?');
});

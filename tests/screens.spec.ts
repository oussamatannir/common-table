import { expect, test, type Page } from '@playwright/test';
import { heading, shared, visit } from './helpers.ts';

const t = shared();

const SCREENS: [string, string | RegExp][] = [
  ['', /Three people/],
  ['dietitian/today', /^Today/], ['dietitian/clients', 'Clients'], ['dietitian/clients/5', /Lina Farah/], ['dietitian/meals', 'Meals'],
  ['kitchen/service', 'Service'], ['kitchen/stock', 'Stock'],
  ['client/week', /^Today/], ['client/progress', 'Progress'], ['client/dietitian', 'Maya Haddad'],
  ['database/break', 'Try to break it'], ['database/questions', 'Questions'], ['database/map', 'Map'],
];
const CONTROLS = ['button', 'link', 'textbox', 'searchbox', 'spinbutton', 'combobox', 'checkbox', 'radio'] as const;

const settled = (page: Page) => expect(page.locator('.skeleton')).toHaveCount(0);

/** The focused element shows a ring, on itself or on the box drawn for it. */
const ringed = (page: Page) =>
  page.evaluate(() => {
    const at = document.activeElement;
    if (!at || at === document.body || at.tagName === 'MAIN') return null;
    const seen = [at, at.nextElementSibling, at.parentElement].some((e) => e && getComputedStyle(e).outlineStyle !== 'none');
    return seen ? null : at.outerHTML.slice(0, 120);
  });

test('every screen has one h1, named controls and no sideways scroll', async () => {
  const { page } = t;
  for (const [path, title] of SCREENS) {
    await visit(page, path, title);
    await settled(page);
    await expect.soft(page.getByRole('heading', { level: 1 }), path).toHaveCount(1);
    for (const role of CONTROLS) await expect.soft(page.getByRole(role, { name: /^\s*$/ }), `${path}: ${role} without a name`).toHaveCount(0);
    const wide = await page.evaluate(() => {
      const main = document.querySelector('main')!;
      return Math.max(document.documentElement.scrollWidth - innerWidth, main.scrollWidth - main.clientWidth);
    });
    expect.soft(wide, `${path} scrolls sideways`).toBeLessThanOrEqual(0);
  }
});

test('keyboard focus is visible', async ({ browserName }) => {
  const { page } = t;
  // Safari's engine moves through links only with Option held
  const tab = browserName === 'webkit' ? 'Alt+Tab' : 'Tab';
  for (const [path, title] of SCREENS) {
    await visit(page, path, title);
    await settled(page);
    for (let i = 0; i < 12; i++) {
      await page.keyboard.press(tab);
      expect.soft(await ringed(page), `${path}: no focus ring`).toBeNull();
    }
  }
});

test('focus goes back to what opened a dialog', async () => {
  const { page } = t;
  const back = async (opener: ReturnType<Page['getByRole']>, after = opener) => {
    await opener.focus();
    await page.keyboard.press('Enter');
    await expect(page.getByRole('dialog')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toBeHidden();
    await expect(after).toBeFocused();
  };
  await visit(page, 'client/week', /^Today/);
  await back(page.getByRole('button', { name: 'Behind this screen' }));
  await back(page.getByRole('button', { name: /^Swap / }).first());

  const more = page.getByRole('button', { name: 'More' });
  for (const item of ['Three things to try', 'About', 'Start over']) {
    await more.click();
    await back(page.getByRole('button', { name: item }), more);
  }
  await visit(page, 'dietitian/clients/5', /Lina Farah/);
  await back(page.getByRole('button', { name: 'Messages' }));
});

test('"Three things to try" leads to each place', async () => {
  const { page } = t;
  for (const [link, title] of [["Open Lina's week", /Lina Farah/], ['Open the kitchen', 'Service'], ['Try to break it', 'Try to break it']] as const) {
    await page.getByRole('button', { name: 'More' }).click();
    await page.getByRole('button', { name: 'Three things to try' }).click();
    await page.getByRole('dialog').getByRole('link', { name: link }).click();
    await expect(heading(page, title)).toBeVisible();
    await expect(page.getByRole('dialog')).toBeHidden();
  }
});

test('reduced motion stops the animations', async () => {
  const { page } = t;
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await visit(page, 'dietitian/clients/5', /Lina Farah/);
  await page.locator('button.meal', { hasText: 'Walnut pesto pasta' }).click();
  await expect(page.getByText('allergic to tree nuts')).toBeVisible();
  expect(await page.evaluate(() => document.getAnimations().length)).toBe(0);
  await visit(page, '', /Three people/);
  expect(await page.evaluate(() => document.getAnimations().length)).toBe(0);
});

test("today's three plates are one size and their text lines up", async () => {
  const { page } = t;
  const before = page.viewportSize()!;
  await visit(page, 'client/week', /^Today/);
  await settled(page);
  for (const size of [before, { width: 1440, height: 900 }, { width: 900, height: 700 }, { width: 390, height: 844 }]) {
    await page.setViewportSize(size);
    const places = await page.locator('.places li').evaluateAll((items) => items.map((li) => {
      const box = (s: string) => li.querySelector(s)?.getBoundingClientRect();
      const plate = box('.big-well > .plate')!;
      return { plate: `${Math.round(plate.width)}x${Math.round(plate.height)}`, slot: box('.slot')!.top, name: box('h2')!.top, status: box('.status')?.top, acts: box('.acts')?.top };
    }));
    const at = `${size.width}x${size.height}`;
    expect.soft(new Set(places.map((p) => p.plate)).size, `${at} plates ${places.map((p) => p.plate)}`).toBe(1);
    if (size.width <= 760) continue; // stacked: nothing to line up across
    for (const row of ['slot', 'name', 'status', 'acts'] as const) {
      const tops = places.map((p) => p[row]).filter((v) => v !== undefined);
      expect.soft(Math.max(...tops) - Math.min(...tops), `${at} ${row} row`).toBeLessThanOrEqual(1);
    }
  }
  await page.setViewportSize(before);
});

test('every meal photo is credited on the site', async () => {
  const { page } = t;
  await visit(page, '', /Three people/);
  await page.getByRole('link', { name: 'Credits' }).click();
  await expect(heading(page, 'Credits')).toBeVisible();
  const photos = page.locator('.photos li');
  await expect(photos).toHaveCount(20);
  for (const photo of await photos.all()) {
    await photo.scrollIntoViewIfNeeded();
    await expect.poll(() => photo.locator('img').evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
    await expect(photo.getByRole('link')).toHaveCount(2);
  }
  for (const file of ['licenses.txt', 'licenses-database.txt']) expect(await (await page.request.get(file)).text()).toMatch(/licen[sc]e/i);
});

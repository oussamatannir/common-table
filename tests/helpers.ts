import { expect, test, type Browser, type BrowserContext, type Page, type TestInfo } from '@playwright/test';

export interface Visit { context: BrowserContext; page: Page; problems: string[] }

/** A fresh browser profile with the demo booted, which takes a few seconds. Errors and outside requests are collected. */
export async function open(browser: Browser, info: TestInfo): Promise<Visit> {
  const context = await browser.newContext(info.project.use);
  const problems: string[] = [];
  const site = new URL(info.project.use.baseURL!).origin;
  context.on('request', (r) => {
    const url = r.url();
    if (!url.startsWith(site) && !url.startsWith('blob:') && !url.startsWith('data:')) problems.push(`request left the site: ${url}`);
  });
  context.on('console', (m) => {
    if (m.type() === 'error') problems.push(`console: ${m.text()}`);
  });
  context.on('weberror', (e) => problems.push(`page error: ${e.error().message}`));
  const page = await context.newPage();
  await page.goto('./');
  await expect(heading(page, 'Three people, one table')).toBeVisible({ timeout: process.env.SITE ? 200_000 : 45_000 });
  return { context, page, problems };
}

export const heading = (page: Page, name: string | RegExp) => page.getByRole('heading', { level: 1, name });

/** Goes to a screen by address and waits for its heading. */
export async function visit(page: Page, path: string, title: string | RegExp) {
  await page.evaluate((hash) => (location.hash = hash), `#/${path}`);
  await expect(heading(page, title)).toBeVisible();
}

/** Tests in one file share a booted page and run in order. */
export function shared() {
  const state = {} as Visit;
  test.describe.configure({ mode: 'serial' });
  test.beforeAll(async ({ browser }, info) => void Object.assign(state, await open(browser, info)));
  test.afterAll(async () => state.context?.close());
  test.afterEach(() => expect(state.problems).toEqual([]));
  return state;
}

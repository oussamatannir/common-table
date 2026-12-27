import { expect, test } from '@playwright/test';
import { shared, visit } from './helpers.ts';

const t = shared();

test('every "Try to break it" attempt is stopped', async () => {
  const { page } = t;
  await visit(page, 'database/break', 'Try to break it');
  const attempts = page.getByRole('navigation', { name: 'Attempts' }).getByRole('button');
  await expect(attempts).toHaveCount(8);
  for (let i = 0; i < 8; i++) {
    await attempts.nth(i).click();
    await page.getByRole('button', { name: 'Run it' }).click();
    await expect(page.locator('.answer.refused strong'), await attempts.nth(i).innerText()).toHaveText(/^(Refused|Nothing came back)$/);
  }
  await expect(page.getByRole('status').filter({ hasText: 'tried' })).toHaveText('8 of 8 tried');
});

test('the question box refuses a write', async () => {
  const { page } = t;
  await visit(page, 'database/questions', 'Questions');
  const box = page.getByRole('textbox', { name: /^SQL/ });
  const run = page.getByRole('button', { name: 'Run query' });
  for (const sql of ['delete from meal', 'with gone as (delete from meal returning *) select * from gone', 'select 1; drop table meal']) {
    await box.fill(sql);
    await run.click();
    await expect(page.getByRole('alert')).toBeVisible();
    await box.fill('select count(*) as meals from meal');
    await run.click();
    await expect(page.getByRole('region', { name: 'Answer', exact: true })).toContainText('20');
  }
});

test('markup in an answer is shown as text, never run', async () => {
  const { page } = t;
  const markup = '<img src=x onerror="document.title=1"><script>document.title=1</script>';
  await page.getByRole('textbox', { name: /^SQL/ }).fill(`select '${markup}' as "<b>name</b>"`);
  await page.getByRole('button', { name: 'Run query' }).click();
  const answer = page.getByRole('region', { name: 'Answer', exact: true });
  await expect(answer).toContainText(markup);
  await expect(answer).toContainText('<b>name</b>', { ignoreCase: true });
  await expect(answer.locator('img, script, b')).toHaveCount(0);
});

test('the busiest meals of the week are drawn as bars', async () => {
  const { page } = t;
  await page.getByRole('button', { name: /planning to cook most this week/ }).click();
  await expect(page.locator('table.with-bars tbody tr')).toHaveCount(12);
});

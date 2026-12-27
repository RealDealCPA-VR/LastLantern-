import { expect, test, type Page } from '@playwright/test';

/**
 * Plays a whole solo match (as quickly as the ready gates allow) and captures the screens used
 * in the README. Also an end-to-end check that a human can always reach the results screen.
 * Run: pnpm test:e2e -g showcase
 */
const SHOTS = 'tests/e2e/.output/screens';

async function act(page: Page) {
  // Choose a target whenever the circle is offering one, then mark ready.
  const circle = page.getByRole('region', { name: 'Council circle' });
  const eligible = circle.locator('.seat.eligible');
  if ((await eligible.count()) > 0 && (await circle.locator('.seat.chosen').count()) === 0) {
    await eligible.first().click({ timeout: 2000 }).catch(() => undefined);
  }
  const ready = page.getByRole('button', { name: 'Ready to move on' });
  if (await ready.isVisible().catch(() => false)) await ready.click({ timeout: 2000 }).catch(() => undefined);
}

test('showcase: a full solo match to the results screen', async ({ page }) => {
  test.setTimeout(8 * 60_000);
  await page.goto('/');
  await page.getByLabel('Your name at the retreat').fill('Rowan');
  await page.getByRole('button', { name: /Play solo/ }).click();
  await page.getByRole('radio', { name: 'Fast' }).click();
  await page.getByRole('button', { name: /Begin the night/ }).click();
  await page.getByRole('dialog', { name: 'Your role card' }).getByRole('button', { name: 'I understand' }).click();

  let boardShot = false;
  let countShot = false;
  let dawnShot = false;
  const results = page.getByRole('heading', { name: /The guests prevail|The Veil takes Blackpine/ });
  const deadline = Date.now() + 7 * 60_000;
  while (!(await results.isVisible().catch(() => false))) {
    expect(Date.now()).toBeLessThan(deadline);
    const title = (await page.locator('.phase-title').textContent().catch(() => '')) ?? '';
    if (!countShot && /Count/i.test(title)) {
      await page.waitForTimeout(1200);
      await page.screenshot({ path: `${SHOTS}/match-count-1440.png` });
      countShot = true;
    }
    if (!dawnShot && /Dawn/i.test(title)) {
      await page.waitForTimeout(1500);
      await page.screenshot({ path: `${SHOTS}/match-dawn-1440.png` });
      dawnShot = true;
    }
    if (countShot && !boardShot && /Discussion/i.test(title)) {
      await page.keyboard.press('n');
      const nb = page.getByRole('complementary', { name: 'Notebook' });
      if (await nb.locator('.corkboard').isVisible().catch(() => false)) {
        await page.waitForTimeout(500);
        await page.screenshot({ path: `${SHOTS}/evidence-board-1440.png` });
        boardShot = true;
      }
      await page.keyboard.press('Escape');
    }
    await act(page);
    await page.waitForTimeout(700);
  }
  await page.waitForTimeout(1500);
  await page.screenshot({ path: `${SHOTS}/results-1440.png` });
  await expect(page.getByRole('heading', { name: 'Who was who' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'The truth, night by night' })).toBeVisible();
  await page.locator('.results-card').evaluate((el) => el.scrollTo(0, el.scrollHeight));
  await page.getByRole('heading', { name: 'The truth, night by night' }).scrollIntoViewIfNeeded();
  await page.screenshot({ path: `${SHOTS}/results-timeline-1440.png` });
});

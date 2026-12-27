import { expect, test, type Page } from '@playwright/test';
import { audit } from './a11y';

/** Accessibility audits, keyboard-only play, reload recovery and player settings. */

async function named(page: Page, name = 'Rowan') {
  await page.goto('/');
  await page.getByLabel('Your name at the retreat').fill(name);
}

test.describe('accessibility audit (WCAG 2.1 AA)', () => {
  test('home, dialogs, rules and tutorial', async ({ page }) => {
    await named(page);
    await audit(page, 'home');

    await page.getByRole('button', { name: /Change portrait|CHANGE/i }).first().click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await audit(page, 'avatar picker');
    await page.keyboard.press('Escape');

    await page.getByRole('button', { name: /Play solo/ }).click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await audit(page, 'solo setup');
    await page.keyboard.press('Escape');

    await page.getByRole('button', { name: /Join a room/ }).click();
    await audit(page, 'join dialog');
    await page.keyboard.press('Escape');

    await page.getByRole('button', { name: 'Settings', exact: true }).first().click();
    await audit(page, 'settings');
    await page.keyboard.press('Escape');

    await page.getByRole('button', { name: /How to play/ }).click();
    await audit(page, 'how to play');
    await page.getByRole('button', { name: /guided first night/i }).click();
    await audit(page, 'tutorial');
  });

  test('lobby and match views', async ({ page }) => {
    await named(page, 'Hazel');
    await page.getByRole('button', { name: /Host a room/ }).click();
    await expect(page.locator('.room-code')).toBeVisible();
    await audit(page, 'lobby');
    await page.getByRole('button', { name: 'Leave' }).click();
    await expect(page.getByRole('button', { name: /Play solo/ })).toBeVisible();

    await page.getByRole('button', { name: /Play solo/ }).click();
    await page.getByRole('radio', { name: 'Fast' }).click();
    await page.getByRole('button', { name: /Begin the night/ }).click();
    const card = page.getByRole('dialog', { name: 'Your role card' });
    await expect(card).toBeVisible();
    await page.waitForTimeout(900);
    await audit(page, 'role card');
    await card.getByRole('button', { name: 'I understand' }).click();
    await expect(page.getByRole('heading', { name: 'Introductions' })).toBeVisible({ timeout: 20_000 });
    await page.waitForTimeout(3500);
    await audit(page, 'match: introductions');
    await page.keyboard.press('n');
    await audit(page, 'notebook');
    await page.keyboard.press('Escape');
    await expect(page.getByRole('heading', { name: 'Night 1' })).toBeVisible({ timeout: 30_000 });
    await page.waitForTimeout(3500);
    await audit(page, 'match: night');
  });
});

test('keyboard only: start a solo match, act at night, vote, and survive a reload', async ({ page }) => {
  test.setTimeout(4 * 60_000);
  await page.goto('/');
  // Tab to the name field and type, without the mouse.
  const name = page.getByLabel('Your name at the retreat');
  for (let i = 0; i < 12 && !(await name.evaluate((el) => el === document.activeElement)); i++) await page.keyboard.press('Tab');
  await expect(name).toBeFocused();
  await page.keyboard.type('Keys');
  const solo = page.getByRole('button', { name: /Play solo/ });
  for (let i = 0; i < 12 && !(await solo.evaluate((el) => el === document.activeElement)); i++) await page.keyboard.press('Tab');
  await expect(solo).toBeFocused();
  await page.keyboard.press('Enter');
  const begin = page.getByRole('button', { name: /Begin the night/ });
  await expect(begin).toBeVisible();
  for (let i = 0; i < 20 && !(await begin.evaluate((el) => el === document.activeElement)); i++) await page.keyboard.press('Tab');
  await expect(begin).toBeFocused();
  await page.keyboard.press('Enter');

  const card = page.getByRole('dialog', { name: 'Your role card' });
  await expect(card).toBeVisible();
  // The dialog takes focus; Enter on its button closes it.
  await expect(card.getByRole('button', { name: 'I understand' })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(card).toBeHidden();

  // Reload mid-match: the session resumes, the role card is not replayed.
  await page.reload();
  await expect(page.getByRole('region', { name: 'Council circle' })).toBeVisible();
  await expect(card).toBeHidden();
  const roleText = await page.locator('.you-role').textContent();
  expect(roleText).toBeTruthy();

  // Move things along the way a keyboard player would: R marks ready in every phase.
  const ballot = page.getByRole('heading', { name: /Ballot/ });
  for (let i = 0; i < 200 && !(await ballot.isVisible().catch(() => false)); i++) {
    await page.locator('body').focus();
    if (await page.getByRole('button', { name: 'Ready to move on' }).isVisible().catch(() => false)) await page.keyboard.press('r');
    await page.waitForTimeout(800);
  }
  // Ballot by keyboard: focus a seat and press Enter.
  await expect(ballot).toBeVisible();
  const seat = page.locator('.stage .seat.eligible').first();
  await seat.focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('.stage .seat.chosen')).toHaveCount(1);
  // R toggles ready from anywhere outside a text field.
  const readyBtn = page.locator('.action-strip button');
  const wasReady = (await readyBtn.getAttribute('aria-pressed')) === 'true';
  await page.locator('.stage .seat.chosen').blur();
  await page.keyboard.press('r');
  // Either the toggle flipped, or every seat was ready and the ballot closed straight away.
  await expect
    .poll(async () => (await ballot.isVisible().catch(() => false)) ? String((await readyBtn.getAttribute('aria-pressed')) === 'true') : 'phase-advanced')
    .toMatch(wasReady ? /false|phase-advanced/ : /true|phase-advanced/);
});

const overflowX = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

test('player settings apply and persist: reduced motion, high contrast, larger text', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Settings', exact: true }).first().click();
  const dlg = page.getByRole('dialog');
  await dlg.getByRole('radio', { name: 'Reduced', exact: true }).click();
  await dlg.getByRole('radio', { name: 'High contrast', exact: true }).click();
  await dlg.getByRole('radio', { name: 'Larger', exact: true }).click();
  await page.keyboard.press('Escape');
  const root = page.locator('html');
  await expect(root).toHaveClass(/reduced-motion/);
  await expect(root).toHaveClass(/high-contrast/);
  expect(await root.evaluate((el) => getComputedStyle(el).fontSize)).toBe('20.8px');
  await page.reload();
  await expect(root).toHaveClass(/reduced-motion/);
  await expect(root).toHaveClass(/high-contrast/);
  // Largest text on the narrowest phone: no sideways scrolling.
  await page.setViewportSize({ width: 360, height: 780 });
  expect(await overflowX(page)).toBeLessThanOrEqual(1);
  await audit(page, 'home: high contrast + larger text');
});

test('200% browser zoom (a 1440×900 screen becomes 720×450 CSS px): home, lobby and match stay usable', async ({ page }) => {
  await page.setViewportSize({ width: 720, height: 450 });
  await named(page, 'Zoe');
  expect(await overflowX(page)).toBeLessThanOrEqual(1);
  await page.getByRole('button', { name: /Play solo/ }).click();
  await page.getByRole('radio', { name: 'Fast' }).click();
  const begin = page.getByRole('button', { name: /Begin the night/ });
  await begin.scrollIntoViewIfNeeded();
  await begin.click();
  const card = page.getByRole('dialog', { name: 'Your role card' });
  await card.getByRole('button', { name: 'I understand' }).click();
  await expect(page.getByRole('region', { name: 'Council circle' })).toBeVisible();
  expect(await overflowX(page)).toBeLessThanOrEqual(1);
  // Every seat is on screen and clickable-sized.
  const seats = page.locator('.stage .seat');
  await expect(seats).toHaveCount(8);
  for (const box of await seats.evaluateAll((els) => els.map((e) => e.getBoundingClientRect().toJSON()))) {
    expect(box.width).toBeGreaterThanOrEqual(24);
    expect(box.left).toBeGreaterThanOrEqual(0);
    expect(box.right).toBeLessThanOrEqual(720);
  }
  await page.screenshot({ path: 'tests/e2e/.output/screens/zoom200-match.png' });
});

test('open tables: a host lists a room, another player finds it and quick-joins', async ({ browser }) => {
  const hostCtx = await browser.newContext();
  const guestCtx = await browser.newContext();
  const hostPage = await hostCtx.newPage();
  const guest = await guestCtx.newPage();

  await named(hostPage, 'Marlow');
  await hostPage.getByRole('button', { name: /Host a room/ }).click();
  const listed = hostPage.getByRole('switch', { name: 'List on open tables' });
  await listed.click();
  await expect(listed).toHaveAttribute('aria-checked', 'true');
  await expect(hostPage.getByRole('switch', { name: 'Invite link required' })).toHaveAttribute('aria-checked', 'false');

  await named(guest, 'Juniper');
  await guest.getByRole('button', { name: /Join a room/ }).click();
  const dlg = guest.getByRole('dialog');
  await expect(dlg.getByRole('heading', { name: 'Open tables' })).toBeVisible();
  await expect(dlg.getByText('Marlow’s table')).toBeVisible();
  await audit(guest, 'join dialog with open tables');
  await guest.screenshot({ path: 'tests/e2e/.output/screens/open-tables-1440.png' });
  await dlg.getByRole('button', { name: 'Quick join' }).click();
  await expect(guest.locator('.room-code')).toBeVisible();
  await expect(hostPage.locator('.member-name', { hasText: 'Juniper' })).toBeVisible();

  await hostCtx.close();
  await guestCtx.close();
});

test('spectating: a listed match can be watched on a delay, with only public information', async ({ browser }) => {
  const hostCtx = await browser.newContext();
  const viewerCtx = await browser.newContext();
  const hostPage = await hostCtx.newPage();
  const viewer = await viewerCtx.newPage();

  await named(hostPage, 'Marlow');
  await hostPage.getByRole('button', { name: /Host a room/ }).click();
  await hostPage.getByRole('switch', { name: 'List on open tables' }).click();
  await expect(hostPage.getByRole('switch', { name: 'Allow spectators' })).toHaveAttribute('aria-checked', 'true');
  await hostPage.getByRole('button', { name: /Light the first lantern/ }).click();
  const card = hostPage.getByRole('dialog', { name: 'Your role card' });
  await card.getByRole('button', { name: 'I understand' }).click();

  await named(viewer, 'Juniper');
  await viewer.getByRole('button', { name: /Join a room/ }).click();
  const dlg = viewer.getByRole('dialog');
  await expect(dlg.getByRole('heading', { name: 'Matches in progress' })).toBeVisible({ timeout: 10_000 });
  await dlg.getByRole('button', { name: 'Watch Marlow’s table' }).click();

  // The delayed feed arrives: the board, with the gallery panel in place of a role.
  const gallery = viewer.getByRole('region', { name: 'The gallery' });
  await expect(gallery).toBeVisible({ timeout: 15_000 });
  await expect(gallery.getByText('2 seconds behind', { exact: false })).toBeVisible();
  await expect(viewer.getByRole('region', { name: 'Council circle' }).getByRole('button')).toHaveCount(10);
  await expect(viewer.getByRole('dialog', { name: 'Your role card' })).toHaveCount(0);
  await expect(viewer.locator('.you-role', { hasText: /Veil|Warden|Drifter|Guest/ })).toHaveCount(0);
  // No living player's role is anywhere in the spectator's cast list.
  await expect(viewer.locator('.cast-row:not(.removed)').getByText(/Veil|Warden|Drifter/)).toHaveCount(0);
  await expect(viewer.getByText('Spectating.').first()).toBeVisible();
  await expect(hostPage.getByText('1 watching')).toBeVisible({ timeout: 10_000 });
  await audit(viewer, 'spectator gallery');
  await viewer.screenshot({ path: 'tests/e2e/.output/screens/spectate-1440.png' });

  // On a phone the gallery sits behind its own tab and nothing overflows.
  await viewer.setViewportSize({ width: 360, height: 740 });
  await viewer.getByRole('button', { name: 'Gallery' }).click();
  await expect(gallery).toBeVisible();
  expect(await viewer.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
  await viewer.screenshot({ path: 'tests/e2e/.output/screens/spectate-360.png' });
  await viewer.setViewportSize({ width: 1440, height: 900 });

  await gallery.getByRole('button', { name: 'Stop watching' }).click();
  await expect(viewer.getByRole('button', { name: /Join a room/ })).toBeVisible();

  await hostCtx.close();
  await viewerCtx.close();
});

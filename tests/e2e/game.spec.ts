import { expect, test, type Page } from '@playwright/test';

const SHOTS = 'tests/e2e/.output/screens';

async function setName(page: Page, name: string) {
  await page.goto('/');
  await page.getByLabel('Your name at the retreat').fill(name);
}

async function startSolo(page: Page, name = 'Rowan') {
  await setName(page, name);
  await page.getByRole('button', { name: /Play solo/ }).click();
  await page.getByRole('radio', { name: 'Fast' }).click();
  await page.getByRole('button', { name: /Begin the night/ }).click();
  const card = page.getByRole('dialog', { name: 'Your role card' });
  await expect(card).toBeVisible();
  return card;
}

async function noHorizontalOverflow(page: Page) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(1);
}

test('home screen is labelled, keyboard reachable and fits 360px', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1, name: /Last Lantern/ })).toBeAttached();
  await expect(page.getByLabel('Your name at the retreat')).toBeVisible();
  // Skip link is the first tab stop.
  await page.keyboard.press('Tab');
  await expect(page.getByRole('link', { name: 'Skip to main content' })).toBeFocused();
  await page.screenshot({ path: `${SHOTS}/home-1440.png` });
  await page.setViewportSize({ width: 360, height: 780 });
  await noHorizontalOverflow(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({ path: `${SHOTS}/home-390.png`, fullPage: true });
});

test('solo: role card, council circle, chat', async ({ page }) => {
  const card = await startSolo(page);
  await expect(card.getByText('For your eyes only')).toBeVisible();
  await page.waitForTimeout(900); // flip animation
  await page.screenshot({ path: `${SHOTS}/role-card-1440.png` });
  await card.getByRole('button', { name: 'I understand' }).click();
  await expect(card).toBeHidden();

  const circle = page.getByRole('region', { name: 'Council circle' });
  await expect(circle.getByRole('button')).toHaveCount(8);
  // Bots are always disclosed.
  await expect(page.locator('.cast-row .tag.bot')).toHaveCount(7);

  await expect(page.getByRole('heading', { name: 'Introductions' })).toBeVisible({ timeout: 20_000 });
  const box = page.getByLabel('Message Lodge');
  await box.fill('Evening, everyone. Who brought the cards?');
  await box.press('Enter');
  await expect(page.getByRole('log').getByText('Evening, everyone. Who brought the cards?')).toBeVisible();
  await page.screenshot({ path: `${SHOTS}/match-intro-1440.png` });

  // Notebook toggles with N and closes with Escape.
  await page.locator('body').click({ position: { x: 5, y: 5 } });
  await page.keyboard.press('n');
  await expect(page.getByRole('complementary', { name: 'Notebook' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('complementary', { name: 'Notebook' })).toBeHidden();

  // Night: the lodge goes quiet and the chat closes for non-Veil players.
  await expect(page.getByRole('heading', { name: 'Night 1' })).toBeVisible({ timeout: 30_000 });
  await page.waitForTimeout(3200); // phase banner
  await page.screenshot({ path: `${SHOTS}/match-night-1440.png` });

  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${SHOTS}/match-night-390.png` });
  await noHorizontalOverflow(page);
  await page.getByRole('button', { name: 'You', exact: true }).click();
  await expect(page.getByRole('region', { name: 'Your role' })).toBeVisible();
  await page.screenshot({ path: `${SHOTS}/match-you-390.png` });
});

test('multiplayer: host and guest meet in a lobby and start together', async ({ browser }) => {
  const hostCtx = await browser.newContext();
  const guestCtx = await browser.newContext();
  const host = await hostCtx.newPage();
  const guest = await guestCtx.newPage();

  await setName(host, 'Hazel');
  await host.getByRole('button', { name: /Host a room/ }).click();
  const code = (await host.locator('.room-code').textContent())!.trim();
  expect(code).toMatch(/^[A-Z0-9]{6}$/);
  await host.screenshot({ path: `${SHOTS}/lobby-1440.png` });

  await setName(guest, 'Idris');
  await guest.getByRole('button', { name: /Join a room/ }).click();
  await guest.getByLabel('Room code').fill(code);
  await guest.getByRole('button', { name: 'Join', exact: true }).click();
  await expect(guest.locator('.room-code')).toHaveText(code);
  await expect(host.locator('.member-name', { hasText: 'Idris' })).toBeVisible();

  // Lobby chat reaches the other side.
  await guest.getByLabel('Message the lobby').fill('Made it through the rain.');
  await guest.getByLabel('Message the lobby').press('Enter');
  await expect(host.getByText('Made it through the rain.')).toBeVisible();

  // Host cannot start until the guest is ready.
  await host.getByRole('button', { name: /Light the first lantern/ }).click();
  await expect(host.getByText(/Waiting for Idris/).first()).toBeVisible();
  await guest.getByRole('button', { name: /I'm ready/ }).click();
  await expect(host.getByText('Everyone is settled by the fire.')).toBeVisible();
  await host.getByRole('button', { name: /Light the first lantern/ }).click();

  for (const p of [host, guest]) {
    const card = p.getByRole('dialog', { name: 'Your role card' });
    await expect(card).toBeVisible();
    await card.getByRole('button', { name: 'I understand' }).click();
    await expect(p.getByRole('region', { name: 'Council circle' }).getByRole('button')).toHaveCount(10);
  }

  await expect(guest.getByRole('heading', { name: 'Introductions' })).toBeVisible({ timeout: 20_000 });
  await host.getByLabel('Message Lodge').fill('Hazel here. Nobody leaves tonight.');
  await host.getByLabel('Message Lodge').press('Enter');
  await expect(guest.getByRole('log').getByText('Hazel here. Nobody leaves tonight.')).toBeVisible();

  // The guest never sees the host's role in the DOM (unless they share the Veil).
  const guestRole = await guest.locator('.you-role').textContent();
  if (!guestRole?.includes('Veil')) {
    await expect(guest.locator('.cast-row').filter({ hasText: 'Hazel' }).getByText(/Veil|Warden|Drifter/)).toHaveCount(0);
  }

  await hostCtx.close();
  await guestCtx.close();
});

test('rules and tutorial are reachable and complete', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: /How to play/ }).click();
  await expect(page.getByRole('heading', { name: 'How to play' })).toBeVisible();
  await page.screenshot({ path: `${SHOTS}/rules-1440.png`, fullPage: true });
  await page.getByRole('button', { name: /guided first night/i }).click();
  await page.getByRole('button', { name: 'Tap to reveal your role card' }).click();
  await page.getByRole('button', { name: /Night falls/ }).click();
  await page.getByRole('button', { name: /Odessa/ }).click();
  await page.getByRole('button', { name: /Wait for dawn/ }).click();
  await expect(page.getByText('Everyone woke up.')).toBeVisible();
  await page.getByRole('button', { name: /Gather in the lodge/ }).click();
  await page.getByRole('button', { name: /Pin Teodor/ }).click();
  await page.getByRole('button', { name: /To the ballot/ }).click();
  await page.getByRole('button', { name: /Teodor/ }).click();
  await expect(page.getByText(/he was the Veil agent/)).toBeVisible();
  await page.getByRole('button', { name: /See the truth/ }).click();
  await expect(page.getByRole('heading', { name: 'The guests prevail' })).toBeVisible();
});

test('every portrait in the picker can be chosen (the dialog is never trapped under the home cards)', async ({ page }) => {
  for (const size of [{ width: 1440, height: 900 }, { width: 360, height: 780 }]) {
    await page.setViewportSize(size);
    await page.goto('/');
    await page.getByRole('button', { name: 'Change your portrait' }).click();
    const dialog = page.getByRole('dialog', { name: 'Choose your portrait' });
    await expect(dialog).toBeVisible();
    const options = dialog.getByRole('option');
    const n = await options.count();
    expect(n).toBeGreaterThan(20);
    // Each option is the topmost element at its own centre: nothing on the page covers it.
    const covered = await options.evaluateAll((els) =>
      els
        .filter((el) => {
          el.scrollIntoView({ block: 'center' });
          const b = el.getBoundingClientRect();
          return !el.contains(document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2));
        })
        .map((el) => el.getAttribute('aria-label')),
    );
    expect(covered, `${size.width}px`).toEqual([]);
    const last = options.nth(n - 1);
    const label = await last.getAttribute('aria-label');
    await last.click();
    await expect(dialog).toBeHidden();
    await page.getByRole('button', { name: 'Change your portrait' }).click();
    await expect(page.getByRole('option', { name: label! })).toHaveAttribute('aria-selected', 'true');
    await page.keyboard.press('Escape');
  }
});

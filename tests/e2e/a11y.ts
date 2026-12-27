import AxeBuilder from '@axe-core/playwright';
import { expect, type Page } from '@playwright/test';

/**
 * WCAG 2.1 A/AA audit of what is on screen right now. Decorative scene layers are aria-hidden and
 * ignored by axe automatically; anything a player can read or operate is checked.
 */
export async function audit(page: Page, label: string): Promise<void> {
  // Let entrance transitions finish so text is measured at its resting colour, not mid-fade.
  await page.evaluate(() =>
    Promise.race([
      Promise.all(
        document
          .getAnimations()
          .filter((x) => x.effect?.getTiming().iterations !== Infinity)
          .map((x) => x.finished.catch(() => undefined)),
      ),
      new Promise((r) => setTimeout(r, 3000)),
    ]),
  );
  // Live content (bot chat) keeps arriving; freeze animations at their resting state. The freeze stays for the
  // rest of the page's life: removing it would restart every entrance animation from blank.
  await page.addStyleTag({ content: '*,*::before,*::after{animation:none!important;transition:none!important}' });
  const result = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
  const problems = result.violations.map((v) => ({
    screen: label,
    rule: v.id,
    impact: v.impact,
    help: v.help,
    nodes: v.nodes.slice(0, 4).map((n) => `${n.target.join(' ')} :: ${n.failureSummary?.split('\n').slice(1).join(' ').trim()}`),
  }));
  expect(problems, JSON.stringify(problems, null, 2)).toEqual([]);
}

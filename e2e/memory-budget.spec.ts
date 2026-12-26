import { test, expect } from '@playwright/test';
import axe from 'axe-core';
test.skip(process.env.NEXT_PUBLIC_STORAGE_BACKEND !== 'local', 'Local only');

for (const [width, height] of [[344, 740], [820, 740], [475, 638], [932, 553], [932, 551]]) for (const theme of ['dark', 'light'] as const) {
  test.describe(`Memory budget ${width}×${height} ${theme}`, () => {
    test.use({ viewport: { width, height }, colorScheme: theme, isMobile: true, hasTouch: true, deviceScaleFactor: 2.625 });
    test('changes a persistent limit, updates the estimate and shows warnings', async ({ page, baseURL }) => {
      await page.route('**/*', route => new URL(route.request().url()).origin === new URL(baseURL!).origin
        ? route.continue() : route.abort());
      await page.goto('/onboarding');
      await page.evaluate(mode => {
        localStorage.setItem('theme', mode);
        localStorage.setItem('mivoa-language', 'fr');
        localStorage.setItem('mivoa:local:settings:v1', JSON.stringify({ openRouterApiKey: 'synthetic' }));
        const date = new Date();
        const day = [date.getFullYear(), date.getMonth(), date.getDate()].join('-');
        localStorage.setItem('mivoa:local:vector-usage:v1', JSON.stringify({
          day, spent: 80, usd: 0.0016, calls: 80, unknown: 0, days: { [day]: { spent: 80, usd: 0.0016, unknown: 0 } },
        }));
      }, theme);
      await page.goto('/');
      const click = (name: string) => page.getByRole('button', { name, exact: true }).click();
      async function inspect(name: string, role: 'menu' | 'dialog') {
        await page.waitForTimeout(350);
        const result = await page.getByRole(role).evaluate(async el => {
          const engine = (window as unknown as { axe: typeof axe }).axe;
          const report = await engine.run(el, { runOnly: ['color-contrast'] });
          return [el.scrollWidth - el.clientWidth, ...report.violations.map(v => v.id)];
        });
        if (process.env.MIVOA_REVIEW_DIR) await page.screenshot({ path: `${process.env.MIVOA_REVIEW_DIR}/${theme}${width}x${height}-${name}.png` });
        expect(result).toEqual([0]);
      }
      const open = async () => {
        await page.addScriptTag({ content: axe.source });
        await click('Paramètres');
        await inspect('bmenu', 'menu');
        await page.getByRole('menuitem', { name: 'Budget mémoire' }).click();
      };
      await open();
      const input = page.getByRole('spinbutton');
      await expect(input).toHaveValue('100');
      await expect(page.getByText(/0,06 USD/)).toBeVisible();
      await expect(page.getByText(/80\/100/).first()).toBeVisible();
      await inspect('budget', 'dialog');
      await input.fill('0');
      await expect(page.getByRole('button', { name: 'Enregistrer la limite' })).toBeDisabled();
      await input.fill('50');
      await expect(page.getByText(/0,03 USD/)).toBeVisible();
      await click('Enregistrer la limite');
      await page.reload();
      await open();
      await expect(input).toHaveValue('50');
      await expect(page.getByText(/Limite mémoire atteinte/).first()).toBeVisible();
      await inspect('bfull', 'dialog');
    });
  });
}

import { test, expect } from '@playwright/test';
import axe from 'axe-core';

test.skip(process.env.NEXT_PUBLIC_STORAGE_BACKEND !== 'local', 'Local storage only');
for (const [width, height] of [[344, 800], [820, 800], [475, 638], [932, 553], [932, 551]]) for (const theme of ['light', 'dark'] as const) {
  test.describe(`Entries ${width}×${height} ${theme}`, () => {
    test.use({ viewport: { width, height }, colorScheme: theme, isMobile: true, hasTouch: true, deviceScaleFactor: 2.625 });
    test('full page, persistent settings, timeline and calendar', async ({ page, baseURL }, info) => {
      const remote: string[] = [];
      await page.route('**/*', route => {
        const url = new URL(route.request().url());
        if (url.origin === new URL(baseURL!).origin) return route.continue();
        remote.push(url.pathname);
        return route.abort();
      });
      await page.goto('/onboarding');
      await page.evaluate(mode => {
        localStorage.setItem('theme', mode);
        localStorage.setItem('mivoa-language', 'fr');
        localStorage.setItem('mivoa:local:settings:v1', JSON.stringify({ openRouterApiKey: 'synthetic' }));
        localStorage.setItem('mivoa:local:memory:v1', JSON.stringify({ enabled: true, excluded: ['private'] }));
        const note = (id: string, content: string, title: string, date: string) => ({
          id, date, title, content, updatedAt: date, createdAt: date,
        });
        const today = new Date().toLocaleDateString('sv-SE');
        localStorage.setItem('mivoa:local:entries:v1', JSON.stringify({
          first: note('first', 'Je veux reprendre la peinture.', 'Mon aquarelle', '2025-03-01'),
          second: note('second', 'J\u2019ai décidé de peindre quinze minutes après le déjeuner.', 'Mon défi', '2025-03-02'),
          third: note('third', 'J\u2019ai enfin peint le ciel autour du phare.', 'Le premier ciel', today),

        }));
      }, theme);
      await page.goto('/');
      const button = (name: string) => page.getByRole('button', { name, exact: true });
      const click = (name: string) => button(name).click();
      const snap = async (name: string) => {
        await page.waitForTimeout(350);
        const result = await page.evaluate(async () => {
          const engine = (window as unknown as { axe: typeof axe }).axe;
          const report = await engine.run(document, { runOnly: ['color-contrast'] });
          return [document.body.scrollWidth - innerWidth, ...report.violations.flatMap(v => v.nodes.map(n => n.html.slice(0, 120)))];
        });
        if (process.env.MIVOA_REVIEW_DIR) await page.screenshot({ path: `${process.env.MIVOA_REVIEW_DIR}/${theme}${width}x${height}-${name}.png` });
        await info.attach(name, { body: await page.screenshot(), contentType: 'image/png' });
        expect.soft(result).toEqual([0]);
      };
      await page.addScriptTag({ content: axe.source });

      for (const tab of ['Journal', 'Fils', 'Bilan', 'Chat IA', 'Entrées']) {
        await click(tab);
        await expect(button('Paramètres')).toBeVisible();
        await expect(button(tab)).toHaveAttribute('aria-current', 'page');
      }
      await expect(page.locator('aside,[role="dialog"]')).toHaveCount(0);
      await expect(page.locator('time').first()).toHaveText(/\d/);
      await snap('timeline');
      await page.getByRole('searchbox').fill('aquarelle');
      await expect(page.locator('time')).toHaveCount(1);
      await click('Réinitialiser');
      await click('Filtres');
      await snap('filters');
      await page.getByRole('combobox', { name: 'Type', exact: true }).selectOption('draft');
      await expect(page.locator('time')).toHaveCount(0);
      await click('Réinitialiser');
      await click('Filtres');
      await click('Calendrier');
      await click('Mois précédent');
      await click('Mois suivant');
      await page.getByRole('region', { name: 'Calendrier des entrées' }).getByRole('button', { name: /1 entrée/ }).click();
      await expect(page.locator('time')).toHaveCount(1);
      await snap('calendar');
      await click('Chronologie');
      await page.getByText('Mon aquarelle', { exact: true }).click();
      const editor = page.getByRole('textbox', { name: 'Écrivez vos pensées...' });
      await expect(editor).toHaveValue('Je veux reprendre la peinture.');
      await click('Entrées');
      await page.getByRole('button', { name: /Nouvelle entrée/i }).click();
      await expect(editor).toHaveValue('');
      await editor.fill('Un texte à conserver');
      await click('Entrées');
      await click('Journal');
      await expect(editor).toHaveValue('Un texte à conserver');
    });
  });
}

import { test, expect } from '@playwright/test';
import axe from 'axe-core';

test.skip(process.env.NEXT_PUBLIC_STORAGE_BACKEND !== 'local', 'Local storage only');

for (const [width, height] of [[344, 760], [820, 760], [475, 638], [932, 553], [932, 551]]) {
  for (const theme of ['dark', 'light'] as const) {
    test.describe(`Thread on Fold ${width}×${height} ${theme}`, () => {
      test.use({ viewport: { width, height }, colorScheme: theme, isMobile: true, hasTouch: true, deviceScaleFactor: 2.625 });

      test('keeps controls visible and sends only confirmed sources', async ({ page, baseURL }, info) => {
        const requests: string[] = [];
        await page.route('**/*', route => {
          const url = new URL(route.request().url());
          if (url.origin === new URL(baseURL!).origin) return route.continue();
          if (url.href !== 'https://openrouter.ai/api/v1/chat/completions') return route.abort();
          requests.push(route.request().postData()!);
          const content = requests.length < 3 ? `Réponse fictive ${requests.length}`
            : JSON.stringify({ title: 'Synthèse', content: 'Résumé fictif', insights: [] });
          return route.fulfill({ json: { choices: [{ message: { role: 'assistant', content } }] } });
        });
        await page.goto('/onboarding');
        await page.evaluate(mode => {
          localStorage.setItem('theme', mode);
          localStorage.setItem('mivoa-language', 'fr');
          localStorage.setItem('mivoa:local:settings:v1', JSON.stringify({
            openRouterApiKey: 'synthetic', selectedModel: 'openrouter/free',
          }));
          const date = new Date().toISOString().slice(0, 10);
          const a = { id: 'a', date, content: `Jardin ${'a'.repeat(150)}`, title: 'Jardin', createdAt: date, updatedAt: date };
          const b = { ...a, id: 'b', title: 'Privé', content: 'UNSELECTED' };
          localStorage.setItem('mivoa:local:entries:v1', JSON.stringify({ a, b }));
        }, theme);
        await page.goto('/');
        await page.addScriptTag({ content: axe.source });
        const dialog = page.getByRole('dialog');
        const click = (name: string) => page.getByRole('button', { name, exact: true }).click();
        await click('Reprendre un fil');
        await page.getByRole('checkbox', { name: /Jardin/ }).check();
        await click('Prévisualiser');
        await expect(dialog.locator('pre')).toContainText('Jardin');
        expect(requests).toHaveLength(0);
        await click('Envoyer dans un nouveau chat');
        await expect(dialog.getByText('Réponse fictive 1')).toBeVisible();
        await dialog.getByRole('textbox').fill('Suite');
        await page.setViewportSize({ width, height: 385 });
        await expect(dialog.getByRole('button', { name: 'Envoyer' })).toBeInViewport({ ratio: 1 });
        await expect(dialog.getByText('Réponse fictive 1')).toBeInViewport();
        await info.attach('keyboard', { body: await page.screenshot(), contentType: 'image/png' });
        const violations = await dialog.evaluate(async element => {
          const engine = (window as unknown as { axe: typeof axe }).axe;
          return (await engine.run(element, { runOnly: ['color-contrast'] })).violations.length;
        });
        expect(violations).toBe(0);
        await click('Envoyer');
        await expect(dialog.getByText('Réponse fictive 2')).toBeVisible();
        await page.setViewportSize({ width, height });
        await click('Résumer la conversation');
        await expect(dialog.getByText('Résumé fictif')).toBeVisible();
        expect(requests.length).toBeGreaterThanOrEqual(3);
        expect(requests.join('')).not.toContain('UNSELECTED');
        expect(requests.every(body => JSON.parse(body).model === 'openrouter/free')).toBe(true);
      });
    });
  }
}

import { test, expect } from '@playwright/test';
import axe from 'axe-core';

test.skip(process.env.NEXT_PUBLIC_STORAGE_BACKEND !== 'local', 'Local storage only');
for (const width of [344, 820]) for (const theme of ['dark', 'light'] as const) {
  test.describe(`Hybrid memory ${width} ${theme}`, () => {
    test.use({ viewport: { width, height: 740 }, colorScheme: theme, isMobile: true, hasTouch: true });
    test('asks first, indexes once and retrieves an original quote by paraphrase', async ({ page, baseURL }) => {
      const calls: string[] = [];
      const chats: string[] = [];
      await page.route('**/*', route => {
        const url = new URL(route.request().url());
        if (url.origin === new URL(baseURL!).origin) return route.continue();
        if (url.pathname === '/api/v1/embeddings' && url.host === 'openrouter.ai') {
          const { input } = route.request().postDataJSON();
          calls.push(JSON.stringify(input));
          const data = input.map((s: string, index: number) => ({ index,
            embedding: Array.from({ length: 256 }, (_, i) => Number(i === (s.includes('Hors sujet') ? 1 : 0))),
          }));
          return route.fulfill({ json: { data, usage: { cost: 0.00002 } } });
        }
        if (url.href !== 'https://openrouter.ai/api/v1/chat/completions') return route.abort();
        chats.push(JSON.stringify(route.request().postDataJSON().messages));
        const content = 'OK';
        return route.fulfill({ json: { choices: [{ message: { role: 'assistant', content } }] } });
      });
      await page.goto('/onboarding');
      await page.evaluate(mode => {
        localStorage.setItem('theme', mode);
        localStorage.setItem('mivoa-language', 'fr');
        localStorage.setItem('mivoa:local:settings:v1', JSON.stringify({ openRouterApiKey: 'synthetic' }));
        localStorage.setItem('mivoa:local:memory:v1', JSON.stringify({ enabled: true, excluded: ['b'] }));
        const a = { id: 'a', date: '2023-01-01', title: 'Hiver', createdAt: '2023-01-01', updatedAt: '2023-01-01',
          content: 'Hors sujet. Les interactions sociales me demandent beaucoup d\u2019énergie.' };
        localStorage.setItem('mivoa:local:entries:v1', JSON.stringify({
          a, b: { ...a, id: 'b', content: 'SECRET' }, c: { ...a, id: 'c', isDraft: true, content: 'SECRET' },
        }));
      }, theme);
      await page.goto('/');
      const click = (name: string) => page.getByRole('button', { name, exact: true }).click();
      await click('Mémoire active');
      await page.locator('summary').filter({ hasText: 'Mémoire à long terme' }).click();
      await page.addScriptTag({ content: axe.source });
      const dialog = page.getByRole('dialog');
      await page.waitForTimeout(350);
      const result = await dialog.evaluate(async el => {
        const engine = (window as unknown as { axe: typeof axe }).axe;
        return [el.scrollWidth - el.clientWidth, (await engine.run(el, { runOnly: ['color-contrast'] })).violations.length];
      });
      expect(result).toEqual([0, 0]);
      if (process.env.MIVOA_REVIEW_DIR) await page.screenshot({ path: `${process.env.MIVOA_REVIEW_DIR}/${theme}${width}hybrid.png` });
      expect(calls).toHaveLength(0);
      await click('Activer la mémoire à long terme');
      await expect(page.getByText('Mémoire à long terme · 1')).toBeVisible();
      expect(calls[0]).not.toContain('SECRET');
      await expect(page.getByText('Requêtes du jour 1/100')).toBeVisible();
      await expect(page.getByText(/0.000020 USD/)).toBeVisible();
      await page.reload();
      await page.getByRole('textbox').fill('Je suis complètement vidée.');
      await click('Envoyer');
      await expect(page.getByText('Souvenirs utilisés (1)')).toBeVisible();
      expect(chats[0]).toContain('interactions sociales');
      expect(chats[0]).not.toMatch(/Hors sujet|SECRET|épuisement social/);
      await click('Mémoire active');
      await page.locator('summary').filter({ hasText: 'Mémoire à long terme' }).click();
      await click('Arrêter et effacer l\u2019index local');
      await expect(page.getByText('Mémoire à long terme · 0')).toBeVisible();
      expect(calls).toHaveLength(2);
      expect(calls[1]).toContain('vidée');
    });
  });
}

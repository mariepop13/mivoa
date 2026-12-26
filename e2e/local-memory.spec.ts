import { test, expect } from '@playwright/test';
import axe from 'axe-core';

test.skip(process.env.NEXT_PUBLIC_STORAGE_BACKEND !== 'local', 'Local storage only');

for (const width of [344, 820]) {
  for (const theme of ['dark', 'light'] as const) {
    test.describe(`Local memory ${width} ${theme}`, () => {
      test.use({ viewport: { width, height: 740 }, colorScheme: theme, isMobile: true, hasTouch: true });

      test('recalls, explains, excludes and pauses without another provider request', async ({ page, baseURL }, info) => {
        const prompts: string[] = [];
        const other: string[] = [];
        await page.route('**/*', route => {
          const url = new URL(route.request().url());
          if (url.origin === new URL(baseURL!).origin) return route.continue();
          if (url.href !== 'https://openrouter.ai/api/v1/chat/completions') {
            other.push(url.hostname);
            return route.abort();
          }
          prompts.push(JSON.stringify(route.request().postDataJSON().messages));
          const content = `Réponse fictive ${prompts.length}`;
          return route.fulfill({ json: { choices: [{ message: { role: 'assistant', content } }] } });
        });
        await page.goto('/onboarding');
        await page.evaluate(mode => {
          localStorage.setItem('theme', mode);
          localStorage.setItem('mivoa-language', 'fr');
          localStorage.setItem('mivoa:local:settings:v1', JSON.stringify({ openRouterApiKey: 'synthetic' }));
          const source = (id: string, date: string, title: string, content: string) => ({
            id, date, title, content, updatedAt: date, createdAt: date,
          });
          localStorage.setItem('mivoa:local:entries:v1', JSON.stringify({
            first: source('first', '2021-01-02', 'Atelier', 'Je suis inquiète de peindre le phare. SECRET_HORS_EXTRAIT.'),
            second: source('second', '2023-01-02', 'Toile', 'Je suis fière de peindre le phare en quinze minutes.'),
            third: source('third', new Date().toLocaleDateString('sv-SE'), 'Bateau', 'SECRET_RECENT'),
          }));
        }, theme);
        await page.goto('/');
        await page.addScriptTag({ content: axe.source });
        const button = (name: string) => page.getByRole('button', { name, exact: true });
        const dialog = page.getByRole('dialog');
        async function check(label: string) {
          await expect(dialog).toBeVisible();
          await info.attach(label, { body: await page.screenshot({ animations: 'disabled' }), contentType: 'image/png' });
          const issues = await dialog.evaluate(async el => {
            const engine = (window as unknown as { axe: typeof axe }).axe;
            const report = await engine.run(el, { runOnly: ['color-contrast'] });
            return [el.scrollWidth - el.clientWidth, report.violations.length];
          });
          expect(issues).toEqual([0, 0]);
        }
        async function send(index: number) {
          await page.getByRole('textbox').fill('Je suis découragée de peindre le phare.');
          await button('Envoyer').click();
          await expect(page.getByText(`Réponse fictive ${index}`, { exact: true }).last()).toBeVisible();
        }
        await expect(button('Mémoire active')).toBeVisible();
        await send(1);
        expect(prompts[0]).toContain('quinze minutes');
        expect(prompts[0]).toContain('inquiète');
        expect(prompts[0]).toContain('Indices à vérifier');
        expect(prompts[0]).toContain('rapprochement');
        expect(prompts[0]).not.toContain('SECRET');
        await button('Souvenirs utilisés (2)').click();
        await check('sources');
        await dialog.getByRole('checkbox', { name: 'Exclure Atelier' }).check();
        await button('Terminer').click();
        await send(2);
        expect(prompts[1]).not.toContain('inquiète');
        expect(prompts[1]).toContain('quinze minutes');
        await button('Mémoire active').click();
        await expect(dialog.getByRole('checkbox', { name: 'Exclure Atelier' })).toBeChecked();
        await dialog.getByRole('checkbox', { name: 'Mémoire automatique' }).uncheck();
        await check('preferences');
        await button('Terminer').click();
        await send(3);
        expect(prompts[2]).not.toMatch(/quinze minutes|inquiète|SECRET/);
        await expect.poll(() => page.evaluate(() => {
          const entries = JSON.parse(localStorage.getItem('mivoa:local:entries:v1')!);
          return Object.values<{ conversationHistory?: unknown[] }>(entries).some(e => e.conversationHistory?.length === 7);
        })).toBe(true);
        await page.reload();
        await expect(button('Mémoire en pause')).toBeVisible();
        await button('Entrées').click();
        await button('Mes fils').click();
        await dialog.getByRole('button', { name: /découragée/ }).first().click();
        await button('Souvenirs utilisés (2)').click();
        await expect(dialog.getByText(/quinze minutes/)).toBeVisible();
        expect(prompts).toHaveLength(3);
        expect(other).toEqual([]);
      });
    });
  }
}

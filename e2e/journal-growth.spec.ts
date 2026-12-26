import { test, expect } from '@playwright/test';
import axe from 'axe-core';

test.skip(process.env.NEXT_PUBLIC_STORAGE_BACKEND !== 'local', 'Local storage only');
for (const [width, height] of [[344, 800], [820, 800], [475, 638], [932, 553], [932, 551]]) for (const theme of ['light', 'dark'] as const) {
  test.describe(`Journal ${width}×${height} ${theme}`, () => {
    test.use({ viewport: { width, height }, colorScheme: theme, isMobile: true, hasTouch: true, deviceScaleFactor: 2.625 });
    test('writes, reflects, opens sources and reviews habits without sending', async ({ page, baseURL }, info) => {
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
          private: note('private', 'SECRET peinture', 'SECRET', today),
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
      await click('Journal');
      const editor = page.getByRole('textbox', { name: 'Écrivez vos pensées...' });
      await editor.fill('Je suis fière. Je peins le phare et ses reflets.');
      await click('Répondre');
      await page.getByLabel('Ta réponse').fill('Je remarque que le ciel est lumineux.');
      await snap('guide');
      await click('Ajouter au journal');
      await click('Terminer');
      await expect(page.getByText('Ressentis exprimés')).toBeVisible();
      await snap('reflection');
      await click('Enregistrer');
      await expect.poll(() => page.evaluate(() => localStorage.getItem('mivoa:local:entries:v1'))).toContain('lumineux');
      await click('Fils');
      await expect(page.getByText('Mon aquarelle', { exact: true })).toBeVisible();
      await expect(page.locator('section').filter({ has: page.getByRole('heading', { name: 'Mes fils' }) }).getByText(/SECRET/)).toHaveCount(0);
      await page.getByText('Pourquoi ce lien ?').first().click();
      await snap('threads');
      await page.getByRole('button', { name: /Mon défi/ }).click();
      await expect(editor).toHaveValue(/quinze minutes/);
      await click('Bilan');
      await click('Ajouter une intention');
      await page.getByLabel('Mon intention').fill('Peindre après le déjeuner');
      await click('Enregistrer');
      await click('Noter une séance');
      await expect(page.getByText('1 séance cette semaine')).toBeVisible();
      await snap('week');
      await click('Semaine précédente');
      await expect(button('Noter une séance')).toHaveCount(0);
      await click('Semaine suivante');
      await page.reload();
      await click('Bilan');
      await expect(page.getByText('1 séance cette semaine')).toBeVisible();
      await click('Annuler la dernière séance');
      await expect(page.getByText('0 séances cette semaine')).toBeVisible();
      await click('Qu\u2019est-ce qui m\u2019a aidée à avancer ?');
      await expect(page.getByRole('textbox')).toHaveValue(/aidée/);
      expect(remote).toEqual([]);
    });
  });
}

for (const question of [
  'Est-ce que j’ai fait des progrès dans mes projets personnels ?',
  'Est-ce que j’avance dans mes projets créatifs même quand j’ai peu de temps ?',
  'Est-ce que je progresse dans mon aquarelle du phare ?',
]) test(`recalls the painting project for ${question}`, async ({ page, baseURL }) => {
  const requests: string[] = [];
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin === new URL(baseURL!).origin) return route.continue();
    if (url.href !== 'https://openrouter.ai/api/v1/chat/completions') return route.abort();
    requests.push(JSON.stringify(route.request().postDataJSON().messages));
    return route.fulfill({ json: { choices: [{ message: { role: 'assistant', content: 'Réponse fictive.' } }] } });
  });
  await page.goto('/onboarding');
  await page.evaluate(() => {
    localStorage.setItem('mivoa-language', 'fr');
    localStorage.setItem('mivoa:local:settings:v1', JSON.stringify({ openRouterApiKey: 'synthetic' }));
    const notes = [
      "Je veux reprendre la peinture à l'aquarelle. Mon idée est de peindre le vieux phare du port, mais je repousse toujours le premier coup de pinceau.",
      "J'ai décidé de peindre quinze minutes après le déjeuner. J'ai laissé mes pinceaux sur la table pour pouvoir commencer sans tout préparer.",
      "J'ai enfin peint le ciel autour du phare en quinze minutes. J'aimerais recommencer demain avec les reflets sur l'eau.",
      "Un pique-nique dans la forêt.",
      "J’ai enfin réparé le phare de mon vélo pour rentrer le soir.",
    ];
    localStorage.setItem('mivoa:local:entries:v1', JSON.stringify(Object.fromEntries(notes.map((content, i) => {
      const date = '2026-03-0' + (i + 1);
      return [date, { content, id: date, date, updatedAt: date, createdAt: date }];
    }))));
  });
  await page.goto('/');
  await page.getByRole('textbox').fill(question);
  await page.getByRole('button', { name: 'Envoyer' }).click();
  await page.getByRole('button', { name: 'Souvenirs utilisés (3)' }).click();
  const dialog = page.getByRole('dialog');
  const openingExcerpt = question.includes('aquarelle') ? /peindre le vieux phare/ : /reprendre la peinture/;
  await expect(dialog.locator('blockquote').filter({ hasText: openingExcerpt })).toBeVisible();
  await expect(dialog.locator('blockquote').filter({ hasText: /décidé de peindre/ })).toBeVisible();
  await expect(dialog.locator('blockquote').filter({ hasText: /enfin peint/ })).toBeVisible();
  expect(requests).toHaveLength(1);
  expect(requests[0]).not.toMatch(/forêt|reflets|vélo/);
});

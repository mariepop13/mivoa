import { expect, test } from '@playwright/test';

test.skip(process.env.NEXT_PUBLIC_STORAGE_BACKEND !== 'local', 'Local storage only');

test('continues a French draft with excerpts without creating another conversation', async ({ page, baseURL }) => {
  const prompts: { role: string; content: string }[][] = [];
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin === new URL(baseURL!).origin) return route.continue();
    if (url.href !== 'https://openrouter.ai/api/v1/chat/completions') return route.abort();
    prompts.push(route.request().postDataJSON().messages);
    return route.fulfill({ json: { choices: [{ message: { role: 'assistant', content: 'Suite du phare' } }] } });
  });
  await page.goto('/onboarding');
  await page.evaluate(() => {
    const date = new Date().toLocaleDateString('sv-SE');
    const stamp = new Date().toISOString();
    const source = { id: 'source', title: 'Aquarelle', date, content: 'Un phare bleu', createdAt: stamp, updatedAt: stamp };
    const draft = { id: 'base', date, content: '', createdAt: stamp, updatedAt: stamp,
      isDraft: true, conversationMode: true, conversationHistory: [
        { role: 'user', content: 'Mon premier message', timestamp: stamp },
        { role: 'assistant', content: 'Previous reply', timestamp: stamp },
      ] };
    localStorage.setItem('mivoa-language', 'fr');
    localStorage.setItem('mivoa:local:settings:v1', JSON.stringify({ openRouterApiKey: 'synthetic' }));
    localStorage.setItem('mivoa:local:entries:v1', JSON.stringify({ source, base: draft }));
  });
  await page.goto('/');
  const draft = page.getByRole('button', { name: /Brouillon/i }).first();
  await page.getByRole('button', { name: 'Entrées', exact: true }).click();
  await draft.click();
  await expect(page.getByText('Previous reply', { exact: true }).last()).toBeVisible();
  await page.getByRole('button', { name: 'Reprendre un fil' }).click();
  await page.getByRole('checkbox', { name: /Aquarelle/ }).check();
  await page.getByRole('button', { name: 'Prévisualiser' }).click();
  expect(prompts).toHaveLength(0);
  await page.getByRole('button', { name: 'Continuer dans ce chat' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.getByText('Suite du phare', { exact: true }).last()).toBeVisible();
  expect(prompts).toHaveLength(1);
  expect(prompts[0][0].content).toContain('Réponds en français');
  expect(prompts[0].slice(1).map(m => m.content)).toEqual([
    'Mon premier message', 'Previous reply', expect.stringContaining('Un phare bleu'),
  ]);
  await page.reload();
  const entries = await page.evaluate(() => JSON.parse(localStorage.getItem('mivoa:local:entries:v1')!));
  expect(Object.keys(entries).sort()).toEqual(['base', 'source']);
  expect(entries.base.conversationHistory).toHaveLength(4);
  expect(entries.base.conversationHistory[2].threadSources[0].id).toBe('source');
  expect(entries.source.content).toBe('Un phare bleu');
  await page.getByRole('button', { name: 'Entrées', exact: true }).click();
  await draft.click();
  await expect(page.getByText('Suite du phare', { exact: true }).last()).toBeVisible();
  await expect(page.getByText('Mon premier message', { exact: true }).last()).toBeVisible();

  await page.getByRole('textbox').fill('Comment poursuivre mon aquarelle?');
  await page.getByRole('button', { name: 'Envoyer', exact: true }).click();
  await expect.poll(() => prompts.length).toBe(2);
  expect(prompts[1][0].content).toContain('Réponds en français');
  expect(prompts[1].slice(1).map(m => m.content)).toEqual([
    'Mon premier message', 'Previous reply', expect.stringContaining('Un phare bleu'),
    'Suite du phare', 'Comment poursuivre mon aquarelle?',
  ]);
  await expect.poll(() => page.evaluate(() =>
    JSON.parse(localStorage.getItem('mivoa:local:entries:v1')!).base.conversationHistory.length
  )).toBe(6);

  await page.evaluate(() => {
    const key = 'mivoa:local:entries:v1';
    const journal = JSON.parse(localStorage.getItem(key)!);
    journal.source.content = 'Un phare vert';
    localStorage.setItem(key, JSON.stringify(journal));
  });
  await page.getByRole('textbox').fill('Et pour la couleur?');
  await page.getByRole('button', { name: 'Envoyer', exact: true }).click();
  await expect(page.getByText(/Une source a changé ou est indisponible/)).toBeVisible();
  expect(prompts).toHaveLength(2);
});

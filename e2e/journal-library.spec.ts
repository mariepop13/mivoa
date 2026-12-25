import { test, expect, type Page } from '@playwright/test';
import { format, subMonths } from 'date-fns';
import { readFile } from 'node:fs/promises';

test.skip(process.env.NEXT_PUBLIC_STORAGE_BACKEND !== 'local', 'Local storage only');

const key = 'mivoa:local:entries:v1';
const stamp = '2025-01-01T12:00:00.000Z';
const entry = {
  id: 'original', title: 'Le rivage', content: 'Café du matin', createdAt: stamp, updatedAt: stamp,
  themes: ['Voyage'], moods: ['Joie'], characters: ['Louise'],
};
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });

test.beforeEach(async ({ page }) => {
  await page.route(/^https:/, route => route.abort());
  await page.goto('/');
  const date = format(subMonths(new Date(), 1), 'yyyy-MM-dd');
  const original = { ...entry, date };
  const thread = {
    ...original, id: 'thread', title: 'Le retour', date: '2024-02-29', content: 'Une réflexion',
    conversationMode: true, linkedEntryIds: ['original'],
    conversationHistory: [
      { role: 'user', timestamp: stamp, content: 'Mon souvenir', threadSources: [
        { id: original.id, title: original.title, date, updatedAt: stamp, passage: original.content },
      ] },
      { role: 'assistant', timestamp: stamp, content: 'Réponse précédente' },
    ],
  };
  await page.evaluate(({ key, original, thread }) => {
    localStorage.setItem('mivoa-language', 'fr');
    localStorage.setItem(key, JSON.stringify({ original, thread }));
    localStorage.setItem('mivoa:local:settings:v1', JSON.stringify({ openRouterApiKey: 'excluded-test-value' }));
  }, { key, original, thread });
  await page.reload();
});

test('opens an entry from one month ago', async ({ page }) => {
  await button(page, 'Entrées').click();
  await button(page, 'Au fil du temps').click();
  await page.getByRole('dialog').getByText('Le rivage').click();
  await expect(page.getByRole('textbox')).toHaveValue(entry.content);
});

test('opens the conversation of a saved thread directly', async ({ page }) => {
  await button(page, 'Entrées').click();
  await button(page, 'Mes fils').click();
  await page.getByRole('dialog').getByText('Le retour').click();
  await expect(page.getByText('Réponse précédente')).toBeVisible();
  await expect(page.getByRole('textbox')).toBeEditable();
});

test('combines date and metadata filters with accent insensitive text', async ({ page }) => {
  await button(page, 'Entrées').click();
  await button(page, 'Recherche avancée').click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('searchbox').fill('cafe');
  for (const choice of ['Voyage', 'Joie', 'Louise']) {
    await dialog.getByRole('combobox').filter({ has: page.getByText(choice, { exact: true }) }).selectOption(choice);
  }
  await dialog.locator('input[type=date]').first().fill('2024-03-01');
  await expect(dialog.getByText('Le retour')).toHaveCount(0);
  await dialog.getByText('Le rivage').click();
  await expect(page.getByRole('textbox')).toHaveValue(entry.content);
});

test('restores threads with their references without overwriting newer text or exporting settings', async ({ page }) => {
  await button(page, 'Entrées').click();
  await button(page, 'Sauvegarde locale').click();
  const pending = page.waitForEvent('download');
  await button(page, 'Télécharger ma sauvegarde').click();
  const backup = await readFile(await (await pending).path());
  expect(backup.toString()).not.toContain('excluded-test-value');
  await page.evaluate(key => {
    const { original } = JSON.parse(localStorage.getItem(key)!);
    localStorage.setItem(key, JSON.stringify({ original: { ...original, content: 'Newer text' } }));
  }, key);
  await page.reload();
  await button(page, 'Entrées').click();
  await button(page, 'Sauvegarde locale').click();
  await page.getByRole('dialog').locator('input[type=file]').setInputFiles({
    name: 'journal.json', mimeType: 'application/json', buffer: backup,
  });
  await expect(page.getByText('Entrées à ajouter · 1')).toBeVisible();
  await button(page, 'Ajouter les entrées manquantes').click();
  const restored = await page.evaluate(key => JSON.parse(localStorage.getItem(key)!), key);
  expect(restored.original.content).toBe('Newer text');
  expect(restored.thread.conversationHistory[0].threadSources[0].id).toBe('original');
  expect(restored.thread.linkedEntryIds).toEqual(['original']);
});

test('restores a legacy archive with emoji maps and leaves storage intact on cancel or error', async ({ page }) => {
  await button(page, 'Entrées').click();
  await button(page, 'Sauvegarde locale').click();
  const input = page.getByRole('dialog').locator('input[type=file]');
  const legacy = {
    format: 'mivoa-local-v1', savedAt: stamp,
    entries: [{ ...entry, id: 'legacy', date: '2025-01-01', moodEmojis: { Joie: '😊' },
      themeEmojis: { Voyage: '🧳' } }],
  };
  const snapshot = () => page.evaluate(key => localStorage.getItem(key), key);
  const before = await snapshot();
  const upload = (data: unknown) => input.setInputFiles({
    name: 'journal.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(data)),
  });
  await upload(legacy);
  await expect(page.getByText('Entrées à ajouter · 1')).toBeVisible();
  await button(page, 'Annuler').click();
  expect(await snapshot()).toBe(before);

  await upload({ ...legacy, entries: [...legacy.entries, {
    ...legacy.entries[0], id: 'invalid', moodEmojis: { Joie: 1 },
  }] });
  await expect(page.getByRole('status').filter({ hasText: 'Fichier invalide' })).toBeVisible();
  expect(await snapshot()).toBe(before);

  await upload(legacy);
  await button(page, 'Ajouter les entrées manquantes').click();
  const restored = JSON.parse((await snapshot())!);
  expect(restored.legacy).toEqual(legacy.entries[0]);
  expect(restored.original).toEqual(JSON.parse(before!).original);
});

for (const width of [390, 820]) {
  test(`opens the journal tools at ${width}px without horizontal scrolling`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await button(page, 'Entrées').click();
    await button(page, 'Recherche avancée').click();
    const dialog = page.getByRole('dialog');
    await expect(dialog.getByRole('searchbox')).toBeVisible();
    expect(await dialog.evaluate(element => element.scrollWidth <= element.clientWidth)).toBe(true);
    await dialog.getByText('Le rivage').click();
    await expect(page.getByRole('textbox')).toHaveValue(entry.content);
  });
}

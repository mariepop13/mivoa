import { expect, test, type Page } from '@playwright/test';

test.skip(process.env.NEXT_PUBLIC_STORAGE_BACKEND !== 'local', 'Local storage only');
test.use({ isMobile: true, hasTouch: true, viewport: { width: 320, height: 640 } });

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });

test.beforeEach(async ({ context, page }) => {
  await context.route(/^https:/, route => route.abort());
  await page.goto('/onboarding');
  await page.evaluate(() => {
    localStorage.setItem('mivoa-language', 'fr');
    localStorage.setItem('mivoa:local:settings:v1', JSON.stringify({ openRouterApiKey: 'synthetic' }));
    const entry = { id: 'a', date: '2025-03-15', content: 'Synthetic entry', title: 'Souvenir',
      createdAt: '2025-03-15T12:00:00Z', updatedAt: '2025-03-15T12:00:00Z' };
    localStorage.setItem('mivoa:local:entries:v1', JSON.stringify({ a: entry }));
  });
  await page.goto('/');
  await expect(button(page, 'Entrées')).toBeVisible();
});

test('disconnects all local tabs, survives reload and keeps entries', async ({ page, context }) => {
  const second = await context.newPage();
  await second.goto('/');
  await expect(button(second, 'Entrées')).toBeVisible();
  for (const tab of [page, second]) {
    await tab.evaluate(() => {
      sessionStorage.setItem('openrouter_oauth_pkce', 'pending');
      sessionStorage.setItem('openrouter_oauth_state', 'pending');
    });
  }
  await button(page, 'Entrées').click();
  await button(page, 'Mon compte').click();
  await page.getByRole('menuitem', { name: 'Se déconnecter' }).click();
  for (const tab of [page, second]) {
    await expect(tab).toHaveURL(/onboarding$/);
    expect(await tab.evaluate(() => [
      sessionStorage.getItem('openrouter_oauth_pkce'), sessionStorage.getItem('openrouter_oauth_state'),
    ])).toEqual([null, null]);
    await tab.reload();
    await expect(tab.getByRole('heading', { name: 'Bienvenue dans Mivoa' })).toBeVisible();
    await tab.goto('/');
    await expect(tab).toHaveURL(/onboarding$/);
    const state = await tab.evaluate(() => ({
      settings: JSON.parse(localStorage.getItem('mivoa:local:settings:v1')!),
      entries: JSON.parse(localStorage.getItem('mivoa:local:entries:v1')!),
    }));
    expect(state.settings).not.toHaveProperty('openRouterApiKey');
    expect(state.entries.a.content).toBe('Synthetic entry');
  }
});

test('keeps input and navigation on screen while folding, rotating or resizing', async ({ page }) => {
  for (const [width, height] of [[320, 640], [360, 780], [820, 720], [740, 360], [360, 430]]) {
    await page.setViewportSize({ width, height });
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
    await expect(button(page, 'Entrées')).toBeInViewport({ ratio: 0.99 });
    await expect(page.getByRole('textbox')).toBeInViewport({ ratio: 0.99 });
    await button(page, 'Entrées').click();
    await button(page, 'Paramètres').click();
    await expect(page.getByRole('menu')).toBeInViewport({ ratio: 0.98 });
    await page.keyboard.press('Escape');
    await button(page, 'Mes fils').click();
    await expect(page.getByRole('dialog')).toBeInViewport({ ratio: 0.98 });
    await page.keyboard.press('Escape');
    await button(page, 'Chat IA').click();
    await expect(page.getByRole('textbox')).toBeInViewport({ ratio: 0.99 });
  }
});

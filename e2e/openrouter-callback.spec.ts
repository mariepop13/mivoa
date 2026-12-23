import { createHash } from 'node:crypto';
import { test, expect } from '@playwright/test';
import axe from 'axe-core';

test.skip(process.env.NEXT_PUBLIC_STORAGE_BACKEND !== 'local', 'Local storage only');

for (const mode of ['accepted', 'denied', 'bad-state'] as const) {
  test(`OAuth callback processes one authorization once: ${mode}`, async ({ page, baseURL }) => {
    const origin = new URL(baseURL!).origin;
    const exchanges: boolean[] = [];
    let challenge = '';
    await page.route('**/*', async route => {
      const url = new URL(route.request().url());
      if (url.origin === origin) return route.continue();
      if (url.hostname !== 'openrouter.ai') return route.abort();
      if (url.pathname === '/auth') {
        const callback = new URL(url.searchParams.get('callback_url')!);
        expect(callback.origin).toBe(origin);
        expect(callback.pathname).toBe('/auth/openrouter/callback');
        challenge = url.searchParams.get('code_challenge')!;
        callback.searchParams.set('code', 'single-use');
        callback.searchParams.set('state', mode === 'bad-state' ? 'invalid' : url.searchParams.get('state')!);
        return route.fulfill({ status: 302, headers: { location: callback.href } });
      }
      if (url.pathname !== '/api/v1/auth/keys') return route.abort();
      const body = route.request().postDataJSON();
      const matches = body.code === 'single-use' && body.code_challenge_method === 'S256'
        && createHash('sha256').update(body.code_verifier).digest('base64url') === challenge;
      exchanges.push(matches);
      const accepted = matches && exchanges.length === 1 && mode === 'accepted';
      // Let client-side settings and translations finish loading during the exchange.
      await new Promise(resolve => setTimeout(resolve, accepted ? 300 : 550));
      return accepted ? route.fulfill({ json: { key: 'synthetic' } })
        : route.fulfill({ status: 403, json: { error: { message: 'Invalid code or code_verifier', code: 403 } } });
    });
    await page.goto('/onboarding');
    await page.getByRole('button', { name: 'Connect with OpenRouter' }).click();
    const saved = () => page.evaluate(() =>
      JSON.parse(localStorage.getItem('mivoa:local:settings:v1') ?? '{}').openRouterApiKey === 'synthetic');
    if (mode === 'accepted') {
      await expect(page.getByText('Successfully connected to OpenRouter!')).toBeVisible();
      await expect(page).toHaveURL(origin + '/');
      expect(await saved()).toBe(true);
    } else {
      await expect(page.getByText('Failed to connect to OpenRouter')).toBeVisible();
      if (mode === 'denied') await expect(page.getByText(/rejected the code/)).toBeVisible();
      await expect(page.getByText(/code_verifier/)).toHaveCount(0);
      await page.addScriptTag({ content: axe.source });
      const failures = await page.getByRole('button', { name: 'Go Back' }).evaluate(async button => {
        const engine = (window as unknown as { axe: typeof axe }).axe;
        return (await engine.run(button.parentElement!, { runOnly: ['color-contrast'] })).violations.length;
      });
      expect(failures).toBe(0);
      expect(await saved()).toBe(false);
      await page.getByRole('button', { name: 'Go Back' }).click();
      await expect(page).toHaveURL(/\/onboarding$/);
    }
    expect(exchanges).toEqual(mode === 'bad-state' ? [] : [true]);
    if (mode !== 'bad-state') {
      expect(await page.evaluate(() => ['openrouter_oauth_pkce', 'openrouter_oauth_state']
        .every(name => sessionStorage.getItem(name) === null))).toBe(true);
    }
  });
}

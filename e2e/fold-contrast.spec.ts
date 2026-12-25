import { expect, test } from '@playwright/test';
import axe from 'axe-core';

test.skip(process.env.NEXT_PUBLIC_STORAGE_BACKEND !== 'local', 'Local storage only');

for (const [width, height] of [[344, 760], [820, 720], [475, 638], [932, 553], [932, 551]]) {
  for (const theme of ['dark', 'light'] as const) {
    test.describe(`Fold ${width}×${height} ${theme}`, () => {
      test.use({
        colorScheme: theme, isMobile: true, hasTouch: true, deviceScaleFactor: 2.625,
        viewport: { width, height },
      });

      test('settings, model selection and advanced search contrast', async ({ page, baseURL }, info) => {
        let requests = 0;
        await page.route('**/*', route => {
          const url = new URL(route.request().url());
          if (url.origin === new URL(baseURL!).origin) return route.continue();
          if (url.hostname === 'openrouter.ai' && url.pathname.endsWith('/models')) {
            requests++;
            if (requests === 1) return route.fulfill({ status: 403, body: 'internal-details' });
            return route.fulfill({ json: { data: ['Sonnet', 'Opus', 'Haiku'].map(name => ({
              id: `anthropic/${name}`, name: `Anthropic: Claude ${name}`,
              pricing: { prompt: '0.000003', completion: '0.000015' }, context_length: 200000,
            })) } });
          }
          return route.abort();
        });
        await page.goto('/onboarding');
        await page.evaluate(mode => {
          localStorage.setItem('theme', mode);
          localStorage.setItem('mivoa:local:settings:v1', JSON.stringify({
            openRouterApiKey: 'synthetic', selectedModel: 'anthropic/Sonnet',
          }));
        }, theme);
        await page.goto('/');
        await page.addScriptTag({ content: axe.source });

        async function inspect(name: string, role: 'menu' | 'dialog') {
          const panel = page.getByRole(role);
          await expect(panel).toBeVisible();
          await expect(page.locator('html')).toHaveClass(new RegExp(theme));
          const bounds = await panel.boundingBox();
          expect(bounds).not.toBeNull();
          if (bounds) {
            expect.soft(bounds.x, name).toBeGreaterThanOrEqual(-1);
            expect.soft(bounds.y, name).toBeGreaterThanOrEqual(-1);
            expect.soft(bounds.x + bounds.width, name).toBeLessThanOrEqual(width + 1);
            expect.soft(bounds.y + bounds.height, name).toBeLessThanOrEqual(height + 1);
          }
          const screenshot = await page.screenshot({
            animations: 'disabled',
            path: process.env.MIVOA_REVIEW_DIR
              ? `${process.env.MIVOA_REVIEW_DIR}/${theme}${width}x${height}-${name}.png`
              : undefined,
          });
          await info.attach(name, { body: screenshot, contentType: 'image/png' });
          const result = await panel.evaluate(async element => {
            const report = await (window as unknown as { axe: typeof axe }).axe.run(element, { runOnly: ['color-contrast'] });
            return {
              violations: report.violations.flatMap(rule => rule.nodes.map(node => node.failureSummary)),
              review: report.incomplete.flatMap(rule => rule.nodes.map(node => node.target)),
            };
          });
          if (result.review.length) {
            info.annotations.push({ type: 'review', description: name + JSON.stringify(result.review) });
          }
          expect.soft(result.violations, name).toEqual([]);
          if (role !== 'dialog') return;
          // axe can miss placeholders and wrapped descriptions on narrow screens.
          const ratios = await panel.evaluate(dialog => {
            function luminance(rgb: string) {
              const [r, g, b] = (rgb.match(/\d+/g) ?? []).map(value => {
                const c = Number(value) / 255;
                return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
              });
              return 0.2126 * r + 0.7152 * g + 0.0722 * b;
            }
            return Array.from(dialog.querySelectorAll('p[id], input[placeholder]'), node => {
              const style = getComputedStyle(node);
              const fg = luminance(node.matches('input') ? getComputedStyle(node, '::placeholder').color : style.color);
              const bg = luminance(style.backgroundColor === 'rgba(0, 0, 0, 0)'
                ? getComputedStyle(dialog).backgroundColor : style.backgroundColor);
              return (Math.max(fg, bg) + 0.05) / (Math.min(fg, bg) + 0.05);
            });
          });
          expect(ratios.length).toBeGreaterThanOrEqual(2);
          for (const ratio of ratios) expect.soft(ratio, name).toBeGreaterThanOrEqual(4.5);
        }

        await page.getByRole('button', { name: 'Entries', exact: true }).click();
        await page.getByRole('button', { name: 'Settings', exact: true }).click();
        await inspect('settings', 'menu');
        const model = page.getByRole('menuitem', { name: /Sonnet/ });
        await model.hover();
        await inspect('settings-hover', 'menu');
        await model.click();
        await expect(page.getByRole('alert').filter({ hasText: 'HTTP 403' })).toBeVisible();
        await expect(page.getByText('internal-details')).toHaveCount(0);
        await inspect('models-denied', 'dialog');
        expect(requests).toBe(1);
        await page.getByRole('button', { name: 'Try again' }).click();
        const opus = page.getByText('Anthropic: Claude Opus');
        await expect(opus).toBeVisible();
        expect(requests).toBe(2);
        await inspect('models', 'dialog');
        const field = page.getByPlaceholder('Search models...');
        await field.fill('Opus');
        await opus.hover();
        await inspect('filtered', 'dialog');
        await field.fill('xyz');
        await expect(page.getByText('No models found')).toBeVisible();
        await inspect('empty', 'dialog');
        await page.keyboard.press('Escape');
        await page.getByRole('button', { name: 'Advanced search', exact: true }).click();
        await inspect('advanced-search', 'dialog');
      });
    });
  }
}

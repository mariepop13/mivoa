import { test, expect } from '@playwright/test';

test.skip(process.env.NEXT_PUBLIC_STORAGE_BACKEND !== 'local', 'Requires local journal storage');

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => {
    const entry = {
      id: 'orig', date: '2025-01-01', title: 'Test journal', content: 'Synthetic example',
      createdAt: '2025-01-01', updatedAt: '2025-01-01',
    };
    localStorage.setItem('mivoa:local:entries:v1', JSON.stringify({ orig: entry }));
    localStorage.setItem('mivoa:local:settings:v1', JSON.stringify({
      openRouterApiKey: 'synthetic-test-key', language: 'en',
    }));
  });
  await page.route('**/chat/completions', async (route) => {
    const { messages } = route.request().postDataJSON();
    const content = messages[0].content.includes('JSON')
      ? JSON.stringify({ title: 'Reflection', content: 'A helpful summary', insights: [] })
      : 'Synthetic reply';
    await route.fulfill({ json: { choices: [{ message: { role: 'assistant', content } }] } });
  });
  await page.reload();
  await page.getByRole('button', { name: 'Resume a thread' }).click();
  await page.getByRole('checkbox', { name: /Test journal/ }).check();
  await page.getByRole('button', { name: 'Preview' }).click();
  await expect(page.locator('pre')).toContainText('Synthetic example');
  await page.getByRole('button', { name: 'Send in a new chat' }).click();
  await expect(page.getByText('Synthetic reply')).toBeVisible();
});

test('persists a follow-up immediately and links back to its original entry', async ({ page }) => {
  await page.getByRole('dialog').getByRole('textbox').fill('Follow up');
  await page.getByRole('dialog').getByRole('button', { name: 'send', exact: true }).click();
  await expect(page.getByText('Synthetic reply')).toHaveCount(2);
  await page.getByRole('button', { name: 'Close / Cancel' }).click();
  await page.reload();
  await page.getByRole('button', { name: 'Entries', exact: true }).click();
  await page.getByRole('button', { name: /^\d.*Draft/ }).click();
  await expect(page.getByText('Follow up')).toBeVisible();
  await page.getByRole('link', { name: 'Test journal' }).click();
  await expect(page.getByRole('heading', { name: 'Test journal' })).toBeVisible();
  await expect(page.getByRole('textbox')).toHaveValue('Synthetic example');
});

test('promotes the same draft to a summary, retaining its source', async ({ page }) => {
  await page.getByRole('button', { name: 'Summarize Conversation' }).click();
  await expect(page.getByText('A helpful summary')).toBeVisible();
  const entries = await page.evaluate(() => JSON.parse(localStorage.getItem('mivoa:local:entries:v1')!));
  expect(Object.keys(entries)).toHaveLength(2);
  const summary = entries[Object.keys(entries).find(id => id !== 'orig')!];
  expect(summary.isDraft).toBe(false);
  expect(summary.conversationHistory[1].threadSources[0].id).toBe('orig');
});

test('blocks summary generation if the source disappeared', async ({ page }) => {
  let requests = 0;
  page.on('request', request => {
    if (request.url().endsWith('/chat/completions')) requests++;
  });
  await page.evaluate(() => localStorage.removeItem('mivoa:local:entries:v1'));
  await page.getByRole('button', { name: 'Summarize Conversation' }).click();
  await expect(page.getByText(/A source changed or is unavailable/)).toBeVisible();
  expect(requests).toBe(0);
});

test('summarizes a reopened thread without creating a second entry', async ({ page }) => {
  await page.getByRole('button', { name: 'Close / Cancel' }).click();
  await page.reload();
  await page.getByRole('button', { name: 'Entries', exact: true }).click();
  await page.getByRole('button', { name: /^\d.*Draft/ }).click();
  await page.getByRole('button', { name: 'Summarize Conversation' }).click();
  await expect(page.getByRole('textbox')).toHaveValue('A helpful summary');
  await page.getByRole('button', { name: 'Entries', exact: true }).click();
  await expect(page.getByRole('button', { name: /Reflection/ })).toBeVisible();
  await expect(page.getByRole('button', { name: /^\d.*Draft/ })).toHaveCount(0);
});

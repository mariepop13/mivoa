import { test, expect } from '@playwright/test';
import type { Page } from '@playwright/test';
import type { Entry } from '../src/repositories/types';
import { languages } from './fixtures/local-recall-languages';

test.skip(process.env.NEXT_PUBLIC_STORAGE_BACKEND !== 'local' ||
  process.env.NEXT_PUBLIC_MIVOA_JOURNAL_TRIAL !== '1', 'Requires the opt-in local journal server');

type Message = {role:string; content:string};
type Language = typeof languages[number];
type Options = { lang?:string; trial?:boolean; enabled?:boolean; excluded?:string[] };

async function setup(page: Page, origin: string, entries: Entry[], options: Options = {}) {
  const requests: Message[][] = [];
  const outside: string[] = [];
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin === origin) return route.continue();
    if (url.href !== 'https://openrouter.ai/api/v1/chat/completions') {
      outside.push(url.origin);
      return route.abort();
    }
    requests.push(route.request().postDataJSON().messages);
    return route.fulfill({json:{choices:[{message:{role:'assistant',content:'Synthetic reply.'}}]}});
  });
  await page.goto('/onboarding');
  await page.evaluate(({entries, options}) => {
    if (options.lang) localStorage.setItem('mivoa-language', options.lang);
    localStorage.setItem('mivoa:local:settings:v1', JSON.stringify({openRouterApiKey:'synthetic-only'}));
    localStorage.setItem('mivoa:local:entries:v1', JSON.stringify(Object.fromEntries(entries.map(entry => [entry.id,entry]))));
    localStorage.setItem('mivoa:local:memory:v1', JSON.stringify({
      enabled:options.enabled ?? true, excluded:options.excluded ?? [],
    }));
    if (options.trial) localStorage.setItem('mivoa:prototype:journal-recall', '1');
  }, {entries, options});
  await page.goto('/');
  return {requests, outside};
}

function excerpts(messages: Message[]): string[] {
  const latest = messages.at(-1)?.content ?? '';
  const excerptsLine = latest.split('\n').find(line => line.startsWith('[{"date":'));
  return excerptsLine ? (JSON.parse(excerptsLine) as {passage:string}[]).map(row => row.passage) : [];
}

async function submit(page: Page, language: Language, query: string, requests: Message[][], count = 1) {
  await page.getByRole('textbox').fill(query);
  await page.getByRole('button', {name:language.send, exact:true}).click();
  await expect.poll(() => requests.length).toBe(count);
  await expect(page.getByText('Synthetic reply.', {exact:true}).last()).toBeVisible();
  return excerpts(requests[count - 1]);
}

for (const language of languages) {
  const mixed = language.cases[0];
  const locale = language.lang === 'en' ? undefined : language.lang;
  test.describe('experimental recall ' + language.lang, () => {
    for (const item of language.cases) {
      test('selects only exact expected excerpts for ' + item.id, async ({page,baseURL}) => {
        const {requests,outside} = await setup(page, baseURL!, item.entries, {lang:locale,trial:true});
        expect(await submit(page, language, item.query, requests)).toEqual(item.expected);
        expect(outside).toEqual([]);
      });
    }

    test('Memory opt-in defaults off and rollback restores the same excerpts', async ({page,baseURL}) => {
      const {requests,outside} = await setup(page, baseURL!, mixed.entries, {lang:locale});
      const toggle = page.getByRole('checkbox', {name:language.toggle,exact:true});
      const open = () => page.getByRole('button',{name:language.memory,exact:true}).click();
      const done = () => page.getByRole('button',{name:language.done,exact:true}).click();

      await open();
      await expect(toggle).not.toBeChecked();
      await done();
      const baseline = await submit(page, language, mixed.query, requests);
      expect(baseline).toEqual([mixed.entries[0].content]);
      await open();
      await toggle.check();
      await done();
      await page.reload();
      await open();
      await expect(toggle).toBeChecked();
      await done();
      expect(await submit(page, language, mixed.query, requests, 2)).toEqual(mixed.expected);
      await open();
      await toggle.uncheck();
      await done();
      expect(await submit(page, language, mixed.query, requests, 3)).toEqual(baseline);
      expect(outside).toEqual([]);
    });

    for (const item of [mixed, language.cases.find(c => c.id === 'opt-out')!]) {
      test('regeneration preserves recall for ' + item.id, async ({page,baseURL}) => {
        const {requests,outside} = await setup(page, baseURL!, item.entries, {lang:locale,trial:true});
        expect(await submit(page, language, item.query, requests)).toEqual(item.expected);
        const userMessage = page.locator('.group').filter({hasText:item.query}).filter({
          has:page.getByRole('button',{name:'Message actions'}),
        }).last();
        await userMessage.getByRole('button',{name:'Message actions'}).click();
        await page.getByRole('menuitem',{name:language.regenerate,exact:true}).click();
        await page.getByRole('alertdialog').getByRole('button',{name:language.confirm,exact:true}).click();
        await expect.poll(() => requests.length).toBe(2);
        expect(excerpts(requests[1])).toEqual(item.expected);
        expect(outside).toEqual([]);
      });
    }

    test('paused memory does not inject any fixture excerpts', async ({page,baseURL}) => {
      const today = new Date().toLocaleDateString('sv-SE');
      const recent = mixed.entries.map(entry => ({...entry, date:today, createdAt:today, updatedAt:today}));
      const {requests,outside} = await setup(page, baseURL!, recent, {lang:locale,trial:true,enabled:false});
      expect(await submit(page, language, mixed.query, requests)).toEqual([]);
      expect(JSON.stringify(requests[0])).not.toContain(mixed.entries[0].content);
      expect(outside).toEqual([]);
    });

    test('an excluded milestone never reappears through progression', async ({page,baseURL}) => {
      const item = language.cases.find(c => c.id === 'progress')!;
      const {requests,outside} = await setup(page, baseURL!, item.entries, {lang:locale,trial:true,excluded:['practice']});
      const actual = await submit(page, language, item.query, requests);
      expect(actual).toEqual([item.expected[0],item.expected[2]]);
      expect(outside).toEqual([]);
    });
  });
}

test('an unsupported stored language uses the English UI and established recall', async ({page,baseURL}) => {
  const language = languages[0];
  const mixed = language.cases[0];
  const {requests,outside} = await setup(page, baseURL!, mixed.entries, {lang:'es',trial:true});
  await page.getByRole('button',{name:language.memory,exact:true}).click();
  await expect(page.getByRole('checkbox',{name:language.toggle,exact:true})).toBeDisabled();
  await page.getByRole('button',{name:language.done,exact:true}).click();
  expect(await submit(page, language, mixed.query, requests)).toEqual([mixed.entries[0].content]);
  expect(outside).toEqual([]);
});

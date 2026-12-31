import { test, expect } from '@playwright/test';
import type { Page } from '@playwright/test';

test.skip(process.env.NEXT_PUBLIC_STORAGE_BACKEND !== 'local' ||
  process.env.NEXT_PUBLIC_MIVOA_JOURNAL_TRIAL !== '1', 'Requires the opt-in local journal server');

const today = new Date().toLocaleDateString('sv-SE');
const note = (id: string, content: string, date = today) => ({
  id, title: id, content, date, createdAt: date, updatedAt: date,
});
const frenchSources = [
  note('oven', 'Le four à convection a déclenché le disjoncteur.'),
  note('fridge', 'Le frigo de la remise a congelé le jus de pomme.'),
  note('pencil', 'Je veux reprendre le dessin de la gare.', '2024-06-10'),
  note('sketch', 'Je commence à dessiner la gare dans mon croquis au fusain chaque samedi.', '2024-06-11'),
  note('exhibit', 'J’ai fini mon dessin des rails pour exposer au café.', '2024-06-12'),
  note('mixed', 'Le frigo a gelé le jus de raisin. Le four à convection a déclenché le disjoncteur.'),
  note('car-right', 'Ma voiture grince en montant la côte.', '2025-05-16'),
  note('car-wrong', 'Ma voiture roule très bien dans le quartier.', '2025-05-17'),
  note('train', 'Le train de la gare a quinze minutes de retard.', '2024-06-13'),
];
const englishSources = [
  note('radiator-mix', 'The radiator rattled in the hall and the air conditioner flooded the porch.'),
  note('radiator-negative', 'The radiator did not rattle in the hall on Monday.'),
  note('car-right', 'My car stalled on the hill.', '2025-05-16'),
  note('car-wrong', 'My car idled in the parking lot.', '2025-05-17'),
];
type Message = { role: string; content: string };

async function setup(page: Page, origin: string, options: { trial?: boolean; enabled?: boolean; lang?: 'fr' | 'en'; storedLanguage?: string; excluded?: string[]; scale?: boolean; mixed?: boolean } = {}) {
  const requests: Message[][] = [];
  const unexpected: string[] = [];
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin === origin) return route.continue();
    if (url.href !== 'https://openrouter.ai/api/v1/chat/completions') {
      unexpected.push(url.origin);
      return route.abort();
    }
    requests.push(route.request().postDataJSON().messages);
    return route.fulfill({ json: { choices: [{ message: { role: 'assistant', content: 'Synthetic reply.' } }] } });
  });
  await page.goto('/onboarding');
  const extras = options.scale ? Array.from({length:200}, (_, i) =>
    note(`filler-${i}`, 'Fictional inventory. A green lantern sits at the municipal booth.', '2024-07-01')) : [];
  const mixed = options.mixed ?
    [note('radiator-mixed', 'Le radiateur a vibré dans le salon et le climatiseur a inondé la véranda.')] : [];
  await page.evaluate(({entries, options}) => {
    localStorage.setItem('mivoa-language', options.storedLanguage ?? options.lang ?? 'fr');
    localStorage.setItem('mivoa:local:settings:v1', JSON.stringify({ openRouterApiKey: 'synthetic-only' }));
    localStorage.setItem('mivoa:local:entries:v1', JSON.stringify(Object.fromEntries(entries.map(e => [e.id,e]))));
    localStorage.setItem('mivoa:local:memory:v1', JSON.stringify({
      enabled: options.enabled ?? true, excluded: options.excluded ?? [],
    }));
    if (options.trial) localStorage.setItem('mivoa:prototype:journal-recall', '1');
  }, {entries:[...(options.lang === 'en' ? englishSources : frenchSources), ...extras, ...mixed], options});
  await page.goto('/');
  return { requests, unexpected };
}

async function send(page: Page, origin: string, query: string, options: Parameters<typeof setup>[2] = {}) {
  const {requests, unexpected} = await setup(page, origin, options);
  await page.getByRole('textbox').fill(query);
  await page.getByRole('button', { name: options.lang === 'en' ? 'send' : 'Envoyer', exact: true }).click();
  await expect(page.getByText('Synthetic reply.', {exact: true}).last()).toBeVisible();
  expect(requests).toHaveLength(1);
  expect(unexpected).toEqual([]);
  const current = JSON.stringify([requests[0][0], requests[0].at(-1)]);
  return { current };
}

const progress = 'Est-ce que je progresse dans mon projet de dessin de la gare?';

for (const trial of [false, true]) {
  test(`preserves the dated progression in the journal, trial=${trial}`, async ({page, baseURL}) => {
    const { current } = await send(page, baseURL!, progress, { trial });
    for (const phrase of ['reprendre le dessin', 'croquis au fusain', 'dessin des rails']) {
      expect(current).toContain(phrase);
    }
    expect(current).not.toContain('quinze minutes de retard');
    await expect(page.getByRole('button', {name:'Souvenirs utilisés (3)'})).toBeVisible();
  });
}

test('coordinated contrast recalls only the oven among 209 entries', async ({page, baseURL}) => {
  const { current } = await send(page, baseURL!,
    'Quel four a déclenché le disjoncteur, et surtout pas le frigo?', { trial:true, scale:true });
  expect(current).toContain('four à convection');
  expect(current).not.toMatch(/jus de pomme|jus de raisin/);
  await expect(page.getByRole('button', {name:/Souvenirs utilisés/})).toBeVisible();
});

test('explicit abstention does not fall through to recent entries', async ({page, baseURL}) => {
  const { current } = await send(page, baseURL!, 'Laisse faire le frigo pour cette conversation.', { trial:true });
  expect(current).not.toMatch(/jus de pomme|four à convection|croquis au fusain/);
  await expect(page.getByRole('button', {name:/Souvenirs utilisés/})).toHaveCount(0);
});

test('an excluded milestone cannot reenter through progression', async ({page, baseURL}) => {
  const { current } = await send(page, baseURL!, progress, { trial:true, excluded:['sketch'] });
  expect(current).toContain('reprendre le dessin');
  expect(current).not.toContain('croquis au fusain');
  await expect(page.getByRole('button', {name:'Souvenirs utilisés (2)'})).toBeVisible();
});

test('turning off automatic memory keeps recent entries out of the trial prompt', async ({page, baseURL}) => {
  const { current } = await send(page, baseURL!, 'Qu’est-ce qui est arrivé au four?', { trial:true, enabled:false });
  expect(current).not.toMatch(/jus de pomme|four à convection|dessin des rails/);
});

test('retains the date when submitting a vehicle alias', async ({page, baseURL}) => {
  const { current } = await send(page, baseURL!, 'Que dit mon char le 2025-05-16?', {trial:true});
  expect(current).toContain('grince en montant la côte');
  expect(current).not.toContain('roule très bien');
});

test('English keeps the full mixed passage on the existing recall path', async ({page, baseURL}) => {
  const { current } = await send(page, baseURL!, 'Which radiator rattled in the hall, but not the air conditioner?',
    {trial:true, lang:'en'});
  expect(current).toContain('The radiator rattled in the hall and the air conditioner flooded the porch.');
});

test('English preserves the negative fact in the source excerpt', async ({page, baseURL}) => {
  const { current } = await send(page, baseURL!, 'Which radiator did not rattle in the hall on Monday?',
    {trial:true, lang:'en'});
  expect(current).toContain('The radiator did not rattle in the hall on Monday.');
});

test('English keeps the requested date without using the trial selector', async ({page, baseURL}) => {
  const { current } = await send(page, baseURL!, 'What happened to my car on 2025-05-16?', {trial:true, lang:'en'});
  expect(current).toContain('My car stalled on the hill.');
  expect(current).not.toContain('My car idled in the parking lot.');
});

for (const abstain of [false, true]) {
  test(`regeneration respects the recall decision, abstention=${abstain}`, async ({page, baseURL}) => {
    const {requests, unexpected} = await setup(page, baseURL!, {trial:true});
    const query = (abstain ? 'Laisse faire le frigo aujourd’hui.' :
      'Quel four a déclenché le disjoncteur, et surtout pas le frigo?').normalize('NFD');
    await page.getByRole('textbox').fill(query);
    await page.getByRole('button', {name:'Envoyer', exact:true}).click();
    await expect(page.getByText('Synthetic reply.', {exact:true})).toBeVisible();
    const userMessage = page.locator('.group').filter({hasText:query}).filter({
      has: page.getByRole('button', {name:'Message actions'}),
    }).last();
    await userMessage.getByRole('button', {name:'Message actions'}).click();
    await page.getByRole('menuitem', {name:/Régénérer à partir/}).click();
    await page.getByRole('alertdialog').getByRole('button', {name:'Nouvelle', exact:true}).click();
    await expect.poll(() => requests.length).toBe(2);
    for (const messages of requests) {
      const prompt = JSON.stringify([messages[0], messages.at(-1)]);
      expect(prompt).not.toMatch(/jus de pomme|jus de raisin/);
      if (abstain) expect(prompt).not.toContain('four à convection');
      else expect(prompt).toContain('four à convection');
    }
    expect(unexpected).toEqual([]);
  });
}

test('French Memory settings opt in and restore the same baseline when turned off', async ({page, baseURL}) => {
  const {requests, unexpected} = await setup(page, baseURL!);
  const query = 'Quel four a déclenché le disjoncteur, et surtout pas le frigo?';
  const openMemory = () => page.getByRole('button', {name:'Mémoire active', exact:true}).click();
  const option = page.getByRole('checkbox', {name:'Rappel amélioré (expérimental)', exact:true});
  const done = () => page.getByRole('button', {name:'Terminer', exact:true}).click();

  async function submit(count: number) {
    await page.getByRole('textbox').fill(query);
    await page.getByRole('button', {name:'Envoyer', exact:true}).click();
    await expect.poll(() => requests.length).toBe(count);
    await expect(page.getByText('Synthetic reply.', {exact:true}).last()).toBeVisible();
    return requests[count - 1].at(-1)?.content;
  }
  await openMemory();
  await expect(option).not.toBeChecked();
  await done();
  const baseline = await submit(1);
  expect(baseline).toMatch(/jus de pomme|jus de raisin/);
  await openMemory();
  await option.check();
  await done();
  await page.reload();
  await openMemory();
  await expect(option).toBeChecked();
  await done();
  const candidate = await submit(2);
  expect(candidate).toContain('four à convection');
  expect(candidate).not.toMatch(/jus de pomme|jus de raisin/);
  await openMemory();
  await option.uncheck();
  await done();
  expect(await submit(3)).toEqual(baseline);
  expect(unexpected).toEqual([]);
});

test('English keeps the opt-in control disabled', async ({page, baseURL}) => {
  await setup(page, baseURL!, {lang:'en'});
  await page.getByRole('button', {name:'Memory on', exact:true}).click();
  await expect(page.getByRole('checkbox', {name:'Improved recall (experimental)', exact:true})).toBeDisabled();
});

test('a stored unsupported language falls back to the English settings', async ({page, baseURL}) => {
  await setup(page, baseURL!, {lang:'en', storedLanguage:'es'});
  await page.getByRole('button', {name:'Memory on', exact:true}).click();
  await expect(page.getByRole('checkbox', {name:'Improved recall (experimental)', exact:true})).toBeDisabled();
});

test('the same opted-in journal recalls the radiator clause and the dated vehicle', async ({page, baseURL}) => {
  const { requests, unexpected } = await setup(page, baseURL!, { trial:true, mixed:true });
  const send = async (query: string, count: number) => {
    await page.getByRole('textbox').fill(query);
    await page.getByRole('button', { name:'Envoyer', exact:true }).click();
    await expect.poll(() => requests.length).toBe(count);
    await expect(page.getByText('Synthetic reply.', {exact:true})).toHaveCount(count);
    return requests[count - 1].at(-1)?.content ?? '';
  };
  const first = await send('Quel radiateur a vibré dans le salon, et surtout pas le climatiseur?'.normalize('NFD'), 1);
  expect(first).toContain('"passage":"Le radiateur a vibré dans le salon"');
  expect(first).not.toContain('inondé la véranda');
  const second = await send('Que dit mon char le 2025-05-16?', 2);
  expect(second).toContain('grince en montant la côte');
  expect(second).not.toContain('roule très bien');
  expect(unexpected).toEqual([]);
});

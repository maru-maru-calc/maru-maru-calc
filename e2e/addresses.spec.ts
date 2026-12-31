import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

// What each address of the site leads to, and what the page says about itself there: its title,
// and the address that a phone's share button sends (rel="canonical").
test.use({ locale: 'ja-JP', viewport: { width: 390, height: 844 } });

function readHead(page: Page) {
  return page.evaluate(() => ({
    title: document.title,
    lang: document.documentElement.lang,
    canonical: document.querySelector<HTMLLinkElement>('link[rel="canonical"]')?.href,
    cardAddress: document.querySelector<HTMLMetaElement>('meta[property="og:url"]')?.content,
    robots: document.querySelector<HTMLMetaElement>('meta[name="robots"]')?.content,
  }));
}

test('the title and the address to send go along from page to page', async ({ page }) => {
  await page.goto('/');
  await expect(page).toHaveTitle('まるまる電卓｜すうじをさわる、子ども向けの計算あそび');
  const home = 'https://maru-maru-calc.github.io/';
  expect((await readHead(page)).canonical).toBe(home);

  await page.getByTestId('landing-puzzle-button').click();
  await expect(page).toHaveTitle('数をつくるパズル100問｜まるまる電卓');
  expect(await readHead(page)).toMatchObject({ canonical: `${home}puzzle`, cardAddress: `${home}puzzle`, lang: 'ja' });

  await page.goBack();
  await expect(page).toHaveTitle('まるまる電卓｜すうじをさわる、子ども向けの計算あそび');
  expect((await readHead(page)).canonical).toBe(home);

  await page.goto('/en');
  await expect(page).toHaveTitle('Marumaru Calculator | A hands-on math playground');
  expect(await readHead(page)).toMatchObject({ canonical: `${home}en`, lang: 'en' });

  await page.goto('/p/46');
  await expect(page).toHaveTitle('パズル #46｜まるまる電卓');
  expect((await readHead(page)).canonical).toBe(`${home}p/46`);

  // The game itself is sent as the page that says what it is.
  await page.goto('/game');
  await expect(page).toHaveTitle('あそぶ｜まるまる電卓');
  expect((await readHead(page)).canonical).toBe(home);
});

test('a puzzle somebody made is in the address to send once the page has been touched', async ({ page }) => {
  await page.goto('/puzzle?m=2.3.4-14');
  await expect(page.getByTestId('stage-goal-target')).toHaveText('14');
  expect((await readHead(page)).canonical).toMatch(/\/puzzle$/);

  await page.mouse.click(195, 800);
  await expect.poll(async () => (await readHead(page)).canonical).toMatch(/\/puzzle\?m=2\.3\.4-14$/);
});

test('the game is read out in the language of the browser', async ({ browser }) => {
  for (const [locale, lang] of [['ja-JP', 'ja'], ['de-DE', 'en']]) {
    const context = await browser.newContext({ locale, viewport: { width: 390, height: 844 } });
    const page = await context.newPage();
    await page.goto('/puzzle');
    await expect(page.locator('html')).toHaveAttribute('lang', lang);
    await context.close();
  }
});

test('an address there is no page at says so, and shows the ways back', async ({ page }) => {
  for (const address of ['/nope', '/nope/nope', '/_sitemap']) {
    await page.goto(address);
    await expect(page.getByTestId('missing-page'), address).toBeVisible();
    await expect(page).toHaveTitle('ページが見つかりません｜まるまる電卓');
    expect(await readHead(page)).toMatchObject({ robots: 'noindex', canonical: undefined });
  }

  await page.getByTestId('missing-page-puzzle').click();
  await expect(page).toHaveURL(/\/puzzle$/);
  await expect(page.locator('[data-testid^="pending-bubble-"]').first()).toBeVisible();
  const head = await readHead(page);
  expect(head.canonical).toMatch(/\/puzzle$/);
  expect(head.robots).not.toContain('noindex');

  await page.goto('/nope');
  await page.getByTestId('missing-page-home').click();
  await expect(page.getByTestId('landing-page')).toBeVisible();
});

test('an address written a little differently leads to the page that was meant', async ({ page }) => {
  for (const [address, place] of [['/EN', /\/en$/], ['/zh', /\/zh-hans$/], ['/puzzle.html', /\/puzzle$/], ['/p', /\/puzzle$/], ['/landing', /\/$/], ['/puzzle.html?m=2.3.4-14', /\/puzzle\?m=2\.3\.4-14$/]] as const) {
    await page.goto(address);
    await expect(page, address).toHaveURL(place);
    await expect(page.getByTestId('missing-page')).toHaveCount(0);
  }
});

// Until the end of 2026 the site stood one step lower on its host.
test('an address from before the site moved leads to the same page, with all that was in it', async ({ page }) => {
  for (const [address, place] of [
    ['/maru-maru-calc/', /:\d+\/$/],
    ['/maru-maru-calc/?lang=en', /:\d+\/en$/],
    ['/maru-maru-calc/ko', /:\d+\/ko$/],
    ['/maru-maru-calc/play', /:\d+\/game$/],
    ['/maru-maru-calc/p/46', /:\d+\/p\/46$/],
    ['/maru-maru-calc/PUZZLE.html', /:\d+\/puzzle$/],
    ['/maru-maru-calc/puzzle?m=2.3.4-14', /:\d+\/puzzle\?m=2\.3\.4-14$/],
  ] as const) {
    await page.goto(address);
    await expect(page, address).toHaveURL(place);
    await expect(page.getByTestId('missing-page')).toHaveCount(0);
  }
  await expect(page.getByTestId('stage-goal-target')).toHaveText('14');

  await page.goto('/maru-maru-calc/puzzle?p=46&x=1#somewhere');
  await expect(page.getByTestId('stage-goal-number')).toHaveText('#46');
  await page.goto('/maru-maru-calc/nope');
  await expect(page.getByTestId('missing-page')).toBeVisible();
});

// What a search engine or a place that shows links gets: the page as it is served, not run. Only
// the exported site has it (`npm run export:web`, then `python3 scripts/serve-spa.py`); the
// development server serves one bare page for every address.
test('every page is served with a head of its own', async ({ request }) => {
  const home = await (await request.get('/')).text();
  test.skip(!home.includes('rel="canonical"'), 'this is not the exported site');

  const site = /<link rel="canonical" href="([^"]+)"/.exec(home)?.[1] as string;
  const cases = [
    ['/', 'ja', 'まるまる電卓｜すうじをさわる、子ども向けの計算あそび', '', 'ogp/ja.jpg'],
    ['/en', 'en', 'Marumaru Calculator | A hands-on math playground', 'en', 'ogp/en.jpg'],
    ['/zh-hant', 'zh-Hant', 'Marumaru 計算機｜可以觸摸的數學遊戲', 'zh-hant', 'ogp/zh-hant.jpg'],
    ['/play', 'ja', 'あそぶ｜まるまる電卓', '', 'ogp/ja.jpg'],
    ['/puzzle', 'ja', '数をつくるパズル100問｜まるまる電卓', 'puzzle', 'ogp-puzzle.png'],
    ['/p/46', 'ja', 'パズル #46｜まるまる電卓', 'p/46', 'ogp/puzzle-46.jpg'],
  ];
  for (const [address, lang, title, place, picture] of cases) {
    const response = await request.get(address);
    expect(response.status(), address).toBe(200);
    const html = await response.text();
    expect(html, address).toContain(`<html lang="${lang}">`);
    expect(html, address).toContain(`<title>${title}</title>`);
    expect(html, address).toContain(`<link rel="canonical" href="${site}${place}" />`);
    expect(html, address).toContain(`<meta property="og:url" content="${site}${place}" />`);
    expect(html, address).toContain(`<meta property="og:image" content="${site}${picture}?v=`);
    expect((await request.get(`/${picture}`)).status(), picture).toBe(200);
    // What it is, as data: readable, and about this site.
    const data = JSON.parse(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/.exec(html)?.[1] ?? '{}');
    expect(data['@graph'][0]['@type'], address).toBe('WebApplication');
    expect(data['@graph'][0].url.startsWith(site), address).toBe(true);
  }

  // The landing page's languages know of each other.
  const others = [...home.matchAll(/<link rel="alternate" hreflang="([^"]+)" href="([^"]+)" \/>/g)].map((match) => [match[1], match[2].replace(site, '')]);
  expect(others).toEqual([['x-default', ''], ['ja', 'ja'], ['en', 'en'], ['zh-Hans', 'zh-hans'], ['zh-Hant', 'zh-hant'], ['ko', 'ko'], ['de', 'de']]);

  const missing = await request.get('/nope');
  expect(missing.status()).toBe(404);
  const missingHtml = await missing.text();
  expect(missingHtml).toContain('<meta name="robots" content="noindex" />');
  expect(missingHtml).not.toContain('rel="canonical"');

  // An old address says which page it was, and has that page's card.
  for (const [address, , title, place, picture] of cases) {
    const html = await (await request.get(`/maru-maru-calc${address}`)).text();
    expect(html, address).toContain(`<title>${title}</title>`);
    expect(html, address).toContain(`<link rel="canonical" href="${site}${place}" />`);
    expect(html, address).toContain(`<meta property="og:image" content="${site}${picture}?v=`);
    expect((await request.get(`/maru-maru-calc/${picture}`)).status(), picture).toBe(200);
  }
  expect((await request.get('/maru-maru-calc/ogp.png')).status()).toBe(200);

  // The list for search engines names pages by the addresses they go by, and only pages there are.
  expect(await (await request.get('/robots.txt')).text()).toContain(`Sitemap: ${site}sitemap.xml`);
  const listed = [...(await (await request.get('/sitemap.xml')).text()).matchAll(/<loc>([^<]+)<\/loc>/g)].map((match) => match[1]);
  expect(listed).toHaveLength(8);
  for (const address of listed) {
    const html = await (await request.get(`/${address.replace(site, '')}`)).text();
    expect(html, address).toContain(`<link rel="canonical" href="${address}" />`);
  }
});

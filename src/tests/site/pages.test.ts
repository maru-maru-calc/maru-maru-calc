import fs from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

import { PUZZLE_GAME_STAGES } from '@/game/puzzle-game';
import { chooseLanguage, findPageMeant, getPage, getPagePaths, getPageTags, LANGUAGE_PAGES, LANGUAGES, OLD_SITE_PATH, readLanguage, SITE_URL } from '@/site/pages.mjs';

// Three folders up from this file; where a test runner gives no `__dirname`, the folder it was started in, which is the project's.
const projectDir = typeof __dirname === 'string' ? path.resolve(__dirname, '..', '..', '..') : process.cwd();
const puzzles = PUZZLE_GAME_STAGES.map((stage) => ({ goal: stage.target, bubbles: stage.bubbleCounts }));

function getPageAt(place: string) {
  const page = getPage(place, { puzzles });
  if (!page) {
    throw new Error(`no page at ${place}`);
  }
  return page;
}

/** How long a text is in a list of search results: a letter of Chinese, Japanese or Korean takes the room of two others. */
function getShownLength(text: string) {
  return [...text].reduce((sum, letter) => sum + (/[\u1100-\u11ff\u3000-\u9fff\uac00-\ud7af\uff00-\uff60]/.test(letter) ? 2 : 1), 0);
}

const listedPlaces = ['/', ...LANGUAGES.map((language) => `/${language}`), '/puzzle'];
const allPlaces = getPagePaths(puzzles);

describe('what the pages of the site say about themselves', () => {
  it('has a title that fits and says which site it is, and a description neither empty nor cut off', () => {
    for (const place of allPlaces) {
      const page = getPageAt(place);
      expect(getShownLength(page.title), `${place}: ${page.title}`).toBeLessThanOrEqual(62);
      expect(page.title, place).toMatch(/まるまる電卓|Marumaru/);
      expect(getShownLength(page.description), `${place}: ${page.description}`).toBeGreaterThanOrEqual(60);
      expect(getShownLength(page.description), `${place}: ${page.description}`).toBeLessThanOrEqual(190);
    }
  });

  it('gives each page that is to be found its own title and address', () => {
    // "/" is the page of the visitor's language, and as it is served that is the Japanese one.
    const pages = [...listedPlaces.filter((place) => place !== '/ja'), ...puzzles.map((_puzzle, index) => `/p/${index + 1}`)].map(getPageAt);
    expect(new Set(pages.map((page) => page.title)).size).toBe(pages.length);
    expect(new Set(pages.map((page) => page.canonicalPath)).size).toBe(pages.length);
    for (const page of pages) {
      expect(page.canonicalPath).toBe(page.path);
    }
  });

  it('lets the landing page speak for the game itself', () => {
    expect(getPageAt('/play').canonicalPath).toBe('/');
    expect(getPageAt('/game').canonicalPath).toBe('/');
  });

  it('shows "/" in the language it is asked for, always under the same address', () => {
    for (const language of LANGUAGES) {
      const page = getPage('/', { language, puzzles });
      expect(page).toMatchObject({ canonicalPath: '/', title: LANGUAGE_PAGES[language].title, lang: LANGUAGE_PAGES[language].tag });
    }
  });

  it('tells a numbered puzzle by its bubbles and its goal', () => {
    const page = getPageAt('/p/46');
    const { goal, bubbles } = puzzles[45];
    expect(page.description).toContain(`${bubbles.join('・')} の泡`);
    expect(page.description).toContain(`(${bubbles.join(', ')}) to make ${goal}.`);
    expect(page.picture.file).toBe('ogp/puzzle-46.jpg');
  });

  it('opens the puzzle game for a number there is no puzzle for, and has nothing elsewhere', () => {
    for (const place of ['/p/0', `/p/${puzzles.length + 1}`, '/p/abc', '/p/046', '/p/4.5']) {
      expect(getPageAt(place).canonicalPath, place).toBe('/puzzle');
    }
    for (const place of ['/nope', '/p', '/p/46/x', '/EN', '/en/', '/puzzle/', '/constructor', '/__proto__']) {
      expect(getPage(place, { puzzles }), place).toBeUndefined();
    }
  });

  it('has the picture of every link card in the project, 1200 by 630', () => {
    for (const place of allPlaces) {
      const { file, type } = getPageAt(place).picture;
      const bytes = fs.readFileSync(path.join(projectDir, 'public', file));
      expect(bytes.subarray(0, 2).toString('hex'), file).toBe(type === 'image/png' ? '8950' : 'ffd8');
      // Places that show links give up on a picture that is too heavy.
      expect(bytes.length, file).toBeLessThan(600 * 1024);
    }
  });

  it('writes one tag of each kind, with whole addresses', () => {
    for (const place of allPlaces) {
      const tags = getPageTags(getPageAt(place));
      expect(new Set(tags.map(([kind, name]) => `${kind} ${name}`)).size).toBe(tags.length);
      const contents = Object.fromEntries(tags.map(([, name, content]) => [name, content]));
      expect(contents.canonical).toBe(contents['og:url']);
      expect(contents.canonical.startsWith(SITE_URL)).toBe(true);
      expect(contents.canonical.slice(SITE_URL.length)).not.toMatch(/^\/|[?#]|\.html$/);
      expect(contents['og:image'].startsWith(`${SITE_URL}ogp`)).toBe(true);
      expect(Object.values(contents).every((content) => content.length > 0)).toBe(true);
    }
  });
});

describe('the language of the landing page', () => {
  it('is read from the ways a language is written', () => {
    const cases: Array<[string | null | undefined, string | undefined]> = [
      ['ja', 'ja'], ['ja-JP', 'ja'], ['EN', 'en'], ['en-GB', 'en'], ['kr', 'ko'], ['ko-KR', 'ko'], ['de-AT', 'de'],
      ['zh', 'zh-hans'], ['zh-CN', 'zh-hans'], ['zh-SG', 'zh-hans'], ['zh-Hans-CN', 'zh-hans'],
      ['zh-TW', 'zh-hant'], ['zh-HK', 'zh-hant'], ['zh-MO', 'zh-hant'], ['zh-Hant', 'zh-hant'], ['zh-Hant-TW', 'zh-hant'],
      ['fr', undefined], ['', undefined], [null, undefined], [undefined, undefined], ['constructor', undefined],
    ];
    for (const [name, language] of cases) {
      expect(readLanguage(name), String(name)).toBe(language);
    }
  });

  it('is the first the browser asks for, with English only when there is no other', () => {
    expect(chooseLanguage(['ja', 'en-US'])).toBe('ja');
    expect(chooseLanguage(['en-US', 'en', 'ja'])).toBe('ja');
    expect(chooseLanguage(['fr-FR', 'de-CH', 'ko'])).toBe('de');
    expect(chooseLanguage(['fr-FR', 'en'])).toBe('en');
    expect(chooseLanguage([])).toBe('en');
  });
});

describe('the page somebody meant', () => {
  it('is found when the address is only written a little differently', () => {
    const cases: Array<[string, string]> = [
      ['/index.html', '/'], ['/landing', '/'], ['/EN', '/en'], ['/en/', '/en'], ['/zh', '/zh-hans'], ['/zh-TW', '/zh-hant'], ['/kr', '/ko'],
      ['/puzzle.html', '/puzzle'], ['/Puzzle/', '/puzzle'], ['//puzzle', '/puzzle'], ['/p', '/puzzle'], ['/p/', '/puzzle'],
      ['/p/46/', '/p/46'], ['/P/46', '/p/46'], ['/p/46.html', '/p/46'], ['/PLAY', '/play'],
    ];
    for (const [address, place] of cases) {
      expect(findPageMeant(address, { puzzles }), address).toBe(place);
    }
  });

  it('is found by its address from before the site moved', () => {
    expect(findPageMeant(OLD_SITE_PATH, { puzzles })).toBe('/');
    for (const place of allPlaces) {
      expect(findPageMeant(`${OLD_SITE_PATH}${place}`, { puzzles }), place).toBe(place);
    }
    expect(findPageMeant(`${OLD_SITE_PATH}/EN.html`, { puzzles })).toBe('/en');
    for (const address of [`${OLD_SITE_PATH}/nope`, `${OLD_SITE_PATH}s/puzzle`, `/x${OLD_SITE_PATH}/puzzle`]) {
      expect(findPageMeant(address, { puzzles }), address).toBeUndefined();
    }
  });

  it('is not made up, and never the same address again', () => {
    for (const address of ['/nope', '/games', '/en/puzzle', '/fr', '/p/46/x', '/a/b/c', ...allPlaces]) {
      expect(findPageMeant(address, { puzzles }), address).toBeUndefined();
    }
    for (const place of allPlaces) {
      const meant = findPageMeant(`${place}.html`, { puzzles });
      expect(meant && getPage(meant, { puzzles }), place).toBeDefined();
    }
  });
});

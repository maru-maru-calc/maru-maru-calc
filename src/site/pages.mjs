// @ts-check
// Every page of the web site: the one address it goes by, and what it says about itself where it
// is not open: in a browser's tab, in a search engine's list, and on the card that a link to it
// shows where links are posted.
//
// Two readers share this file, so that they cannot say different things:
//   - scripts/write-pages.mjs writes these words into each page as it is served, which is what
//     search engines and the makers of link cards read;
//   - src/site/page-head.ts keeps them right in the browser, where the app goes from one page to
//     another without loading it. (A phone's share button sends the address written there.)
// It is plain JavaScript because the first of them runs without a build.

/** The site's address, with the "/" at its end. */
export const SITE_URL = 'https://maru-maru-calc.github.io/';
export const SITE_NAME = 'まるまる電卓';

/**
 * Where the site stood until the end of 2026: every path had this before it. Links from then
 * are still about, and still lead to their pages (scripts/write-old-addresses.mjs).
 */
export const OLD_SITE_PATH = '/maru-maru-calc';

/**
 * Counts up when a picture for link cards is drawn again: places that show links keep a picture
 * for a long time, and only a new address makes them fetch it again.
 */
export const CARD_VERSION = 1;

/**
 * @typedef {'ja' | 'en' | 'zh-hans' | 'zh-hant' | 'ko' | 'de'} Language
 *
 * @typedef {object} LanguagePage The landing page in one language.
 * @property {string} tag The language as HTML writes it.
 * @property {string} openGraphLocale The language as link cards write it.
 * @property {string} ownName What the language is called in itself.
 * @property {string} siteName What the site is called in this language.
 * @property {string} title
 * @property {string} description
 * @property {string} cardLead The words under the name on the picture of its link card.
 * @property {string} cardNote The small words under those.
 * @property {string} cardAlt What that picture shows.
 *
 * @typedef {object} PuzzleOnPage
 * @property {number} goal
 * @property {readonly number[]} bubbles
 *
 * @typedef {object} Page
 * @property {string} path The page's place on the site, with the "/" before it.
 * @property {string} canonicalPath The address the page is known by. Pages that are one and the same thing share it.
 * @property {string} lang The language of the page's words, as HTML writes it.
 * @property {boolean} [isGame] The page shows no words, only a game. What is read out there goes by the browser's language.
 * @property {string} openGraphLocale
 * @property {string} siteName
 * @property {string} title
 * @property {string} description
 * @property {string} cardTitle What its link card says: the title, unless there is something better to say to a friend.
 * @property {string} cardDescription
 * @property {{ file: string, type: string, alt: string }} picture The picture on its link card (a file of the site, 1200 by 630).
 */

/** The languages the landing page is written in, in the order the links to them stand. @type {Record<Language, LanguagePage>} */
export const LANGUAGE_PAGES = {
  ja: {
    tag: 'ja',
    openGraphLocale: 'ja_JP',
    ownName: '日本語',
    siteName: SITE_NAME,
    title: 'まるまる電卓｜すうじをさわる、子ども向けの計算あそび',
    description: 'まるをさわって、動かして。足し算・引き算・掛け算・割り算から九九・筆算まで、数を見た目で感じる子ども向けの計算あそび。3歳ごろから。無料、インストール不要。おとな向けのパズルも100問。',
    cardLead: 'すうじを さわろう',
    cardNote: '足し算から筆算まで。子ども向けの計算あそび',
    cardAlt: 'まるまる電卓。海の中で、まるが5つ入ったあわが、まるが8つ入ったうつわの上に浮かんでいる。クマノミ、ナンヨウハギ、歌う人魚もいる',
  },
  en: {
    tag: 'en',
    openGraphLocale: 'en_US',
    ownName: 'English',
    siteName: 'Marumaru Calculator',
    title: 'Marumaru Calculator | A hands-on math playground',
    description: 'Touch and move little maru circles and see how numbers work, from adding to long division. Free in your browser, from about age 3, with 100 puzzles for grown-ups.',
    cardLead: 'Touch numbers',
    cardNote: 'A hands-on math playground for kids',
    cardAlt: 'Marumaru Calculator. Under the sea, a bubble with five maru floats over a bowl with eight, among a clownfish, a blue tang and a singing mermaid',
  },
  'zh-hans': {
    tag: 'zh-Hans',
    openGraphLocale: 'zh_CN',
    ownName: '简体中文',
    siteName: 'Marumaru 计算器',
    title: 'Marumaru 计算器｜可触摸的数学游戏',
    description: '触摸、移动小圆点，亲眼看见数字的变化。从加减乘除到乘法表和竖式，大约 3 岁起就能玩的数学游戏。免费，无需安装。另有 100 道给大人的谜题。',
    cardLead: '触摸数字',
    cardNote: '给孩子的、可触摸的数学游戏',
    cardAlt: 'Marumaru 计算器。海里，装着 5 个圆点的泡泡浮在装有 8 个圆点的碗上方，旁边有小丑鱼、蓝吊鱼和唱歌的美人鱼',
  },
  'zh-hant': {
    tag: 'zh-Hant',
    openGraphLocale: 'zh_TW',
    ownName: '繁體中文',
    siteName: 'Marumaru 計算機',
    title: 'Marumaru 計算機｜可以觸摸的數學遊戲',
    description: '觸摸、移動小圓點，親眼看見數字的變化。從加減乘除到乘法表和直式，大約 3 歲起就能玩的數學遊戲。免費，無需安裝。另有 100 題給大人的謎題。',
    cardLead: '觸摸數字',
    cardNote: '給孩子的、可以觸摸的數學遊戲',
    cardAlt: 'Marumaru 計算機。海裡，裝著 5 個圓點的泡泡浮在裝有 8 個圓點的碗上方，旁邊有小丑魚、藍吊魚和唱歌的美人魚',
  },
  ko: {
    tag: 'ko',
    openGraphLocale: 'ko_KR',
    ownName: '한국어',
    siteName: 'Marumaru Calculator',
    title: 'Marumaru Calculator | 만지며 배우는 수학 놀이',
    description: '작은 maru 원을 만지고 움직이며 숫자의 변화를 눈으로 느껴요. 더하기부터 나누기, 구구단, 세로셈까지. 만 3세쯤부터, 무료, 설치 없이. 어른을 위한 퍼즐도 100문제.',
    cardLead: '숫자를 만져 보자',
    cardNote: '만지며 배우는 어린이 수학 놀이',
    cardAlt: 'Marumaru Calculator. 바닷속에서 원 5개가 든 거품이 원 8개가 담긴 그릇 위에 떠 있고, 흰동가리와 블루탱, 노래하는 인어가 있다',
  },
  de: {
    tag: 'de',
    openGraphLocale: 'de_DE',
    ownName: 'Deutsch',
    siteName: 'Marumaru Calculator',
    title: 'Marumaru Calculator | Mathe zum Anfassen',
    description: 'Berühre und bewege kleine maru-Kreise und sieh, wie Zahlen funktionieren. Kostenlos im Browser, etwa ab 3 Jahren. Mit 100 Rätseln für Erwachsene.',
    cardLead: 'Zahlen anfassen',
    cardNote: 'Ein Mathe-Spielplatz für Kinder',
    cardAlt: 'Marumaru Calculator. Unter Wasser schwebt eine Blase mit fünf maru über einer Schale mit acht, dazu ein Clownfisch, ein Doktorfisch und eine singende Meerjungfrau',
  },
};

export const LANGUAGES = /** @type {Language[]} */ (Object.keys(LANGUAGE_PAGES));

// Other ways a language is written, by browsers ("zh-TW") and in addresses ("?lang=kr").
/** @type {Record<string, Language>} */
const OTHER_LANGUAGE_NAMES = {
  jp: 'ja',
  kr: 'ko',
  zh: 'zh-hans',
  'zh-tw': 'zh-hant',
  'zh-hk': 'zh-hant',
  'zh-mo': 'zh-hant',
};

/**
 * The language a name stands for, or undefined. The longest part of it that is known counts:
 * "zh-Hant-TW" is "zh-hant", "de-AT" is "de".
 *
 * @param {string | null | undefined} name
 * @returns {Language | undefined}
 */
export function readLanguage(name) {
  for (let parts = (name ?? '').toLowerCase().split('-'); parts.length > 0; parts = parts.slice(0, -1)) {
    const text = parts.join('-');
    if (Object.hasOwn(LANGUAGE_PAGES, text)) {
      return /** @type {Language} */ (text);
    }
    if (Object.hasOwn(OTHER_LANGUAGE_NAMES, text)) {
      return OTHER_LANGUAGE_NAMES[text];
    }
  }
  return undefined;
}

/**
 * The language to greet a visitor in, from the languages their browser asks for. English is
 * taken only when there is no other: many browsers ask for it first without their owner's doing.
 *
 * @param {readonly string[]} wanted
 * @returns {Language}
 */
export function chooseLanguage(wanted) {
  return wanted.map(readLanguage).find((language) => language !== undefined && language !== 'en') ?? 'en';
}

/** @param {string} path @param {Language} language @param {string} [canonicalPath] @returns {Page} */
function getLandingPage(path, language, canonicalPath = path) {
  const { tag, openGraphLocale, siteName, title, description, cardAlt } = LANGUAGE_PAGES[language];
  return {
    path,
    canonicalPath,
    lang: tag,
    openGraphLocale,
    siteName,
    title,
    description,
    cardTitle: title,
    cardDescription: description,
    picture: { file: `ogp/${language}.jpg`, type: 'image/jpeg', alt: cardAlt },
  };
}

/** The puzzle game. Its page is also where the address of a puzzle a player made leads ("/puzzle?m=..."), so its card says that somebody made one. @param {string} path @returns {Page} */
function getPuzzleGamePage(path) {
  return {
    path,
    canonicalPath: '/puzzle',
    lang: 'ja',
    isGame: true,
    openGraphLocale: 'ja_JP',
    siteName: SITE_NAME,
    title: `数をつくるパズル100問｜${SITE_NAME}`,
    description: 'あわをぜんぶ使って、ゴールの数をぴったり作るパズル。足す・引く・掛ける・割るを、どの順番で？ 答えは1通りだけの100問と、1分チャレンジ。無料、インストール不要。',
    cardTitle: 'パズルができたよ。とける？ | Can you solve this puzzle?',
    cardDescription: '泡をぜんぶ使って、ゴールの数を作ろう。 Use every bubble to reach the goal.',
    picture: { file: 'ogp-puzzle.png', type: 'image/png', alt: 'えんぴつのしるしと「= ?」、4つの演算、3つの泡。だれかが作ったパズル' },
  };
}

/** One of the numbered puzzles: its card shows that puzzle. @param {number} number @param {PuzzleOnPage} puzzle @returns {Page} */
function getNumberedPuzzlePage(number, { goal, bubbles }) {
  const path = `/p/${number}`;
  const description = `${bubbles.join('・')} の泡をぜんぶ使って、${goal} を作ろう。 Use every bubble (${bubbles.join(', ')}) to make ${goal}.`;
  return {
    path,
    canonicalPath: path,
    lang: 'ja',
    isGame: true,
    openGraphLocale: 'ja_JP',
    siteName: SITE_NAME,
    title: `パズル #${number}｜${SITE_NAME}`,
    description,
    cardTitle: `パズル #${number}、とける？ | Can you solve puzzle #${number}?`,
    cardDescription: description,
    picture: { file: `ogp/puzzle-${number}.jpg`, type: 'image/jpeg', alt: `パズル #${number}：${bubbles.join('・')} の泡で ${goal} を作る` },
  };
}

/** The paths of all pages of the site. @param {readonly unknown[]} puzzles The numbered puzzles. */
export function getPagePaths(puzzles) {
  return ['/', ...LANGUAGES.map((language) => `/${language}`), '/play', '/game', '/puzzle', ...puzzles.map((_puzzle, index) => `/p/${index + 1}`)];
}

/**
 * The page at a path of the site ("/", "/en", "/puzzle", "/p/46"), or undefined where there is none.
 *
 * @param {string} path
 * @param {{ language?: Language, puzzles: readonly PuzzleOnPage[] }} site The language "/" is shown in (it goes by the browser's; Japanese as it is served), and the numbered puzzles.
 * @returns {Page | undefined}
 */
export function getPage(path, { language = 'ja', puzzles }) {
  const name = path.slice(1);
  if (name === '') {
    return getLandingPage('/', language);
  }
  if (Object.hasOwn(LANGUAGE_PAGES, name)) {
    return getLandingPage(path, /** @type {Language} */ (name));
  }
  if (name === 'play' || name === 'game') {
    // The game itself, with a phone drawn around it and without. It has no words of its own to be
    // found by: the landing page speaks for it, and is where a link sent from it leads.
    return { ...getLandingPage(path, language, '/'), isGame: true, title: language === 'ja' ? `あそぶ｜${SITE_NAME}` : `Play | ${LANGUAGE_PAGES[language].siteName}` };
  }
  if (name === 'puzzle') {
    return getPuzzleGamePage(path);
  }
  const numberText = /^p\/([^/]+)$/.exec(name)?.[1];
  if (numberText === undefined) {
    return undefined;
  }
  const number = /^[1-9][0-9]*$/.test(numberText) ? Number(numberText) : 0;
  const puzzle = puzzles[number - 1];
  // A number there is no puzzle for opens the puzzle game at its start.
  return puzzle ? getNumberedPuzzlePage(number, puzzle) : getPuzzleGamePage(path);
}

/** What the page says that is shown where there is none. @param {Language} language */
export function getMissingPageTitle(language) {
  return language === 'ja' ? `ページが見つかりません｜${SITE_NAME}` : `Page not found | ${LANGUAGE_PAGES[language].siteName}`;
}

/**
 * The page somebody meant by an address that is only written a little differently: with ".html"
 * or "/" at its end, in capitals, with another name of a language, cut short ("/p" of "/p/46"),
 * or as it was before the site moved. Undefined when no page is near.
 *
 * @param {string} path
 * @param {{ puzzles: readonly PuzzleOnPage[] }} site
 * @returns {string | undefined}
 */
export function findPageMeant(path, { puzzles }) {
  let meant = path.toLowerCase().replace(/\/{2,}/g, '/').replace(/\/$/, '').replace(/\.html?$/, '');
  if (`${meant}/`.startsWith(`${OLD_SITE_PATH}/`)) {
    meant = meant.slice(OLD_SITE_PATH.length);
  }
  if (meant === '' || meant === '/index' || meant === '/landing') {
    meant = '/';
  } else if (meant === '/p') {
    meant = '/puzzle';
  } else if (!getPage(meant, { puzzles })) {
    const language = /^\/[a-z-]+$/.test(meant) ? readLanguage(meant.slice(1)) : undefined;
    if (!language) {
      return undefined;
    }
    meant = `/${language}`;
  }
  return meant === path ? undefined : meant;
}

/**
 * The tags of a page's head that search engines, link cards and share buttons read, each as
 * [what it is, its name, its content].
 *
 * @param {Page} page
 * @returns {Array<['name' | 'property' | 'rel', string, string]>}
 */
export function getPageTags(page) {
  const address = SITE_URL + page.canonicalPath.slice(1);
  const picture = `${SITE_URL}${page.picture.file}?v=${CARD_VERSION}`;
  return [
    ['name', 'description', page.description],
    ['name', 'robots', 'max-image-preview:large'],
    ['rel', 'canonical', address],
    ['property', 'og:site_name', page.siteName],
    ['property', 'og:locale', page.openGraphLocale],
    ['property', 'og:type', 'website'],
    ['property', 'og:title', page.cardTitle],
    ['property', 'og:description', page.cardDescription],
    ['property', 'og:url', address],
    ['property', 'og:image', picture],
    ['property', 'og:image:type', page.picture.type],
    ['property', 'og:image:width', '1200'],
    ['property', 'og:image:height', '630'],
    ['property', 'og:image:alt', page.picture.alt],
    ['name', 'twitter:card', 'summary_large_image'],
    ['name', 'twitter:site', '@nozomitaguchi'],
    ['name', 'twitter:creator', '@nozomitaguchi'],
    ['name', 'twitter:title', page.cardTitle],
    ['name', 'twitter:description', page.cardDescription],
    ['name', 'twitter:image', picture],
    ['name', 'twitter:image:alt', page.picture.alt],
  ];
}

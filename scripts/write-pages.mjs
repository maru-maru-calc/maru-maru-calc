// Turns the one page Expo exports into the pages of the site. Run by `npm run export:web`.
//
// The app is a single page: Expo writes dist/index.html, and the app looks at the address to see
// what to show. But the site is served as files (GitHub Pages), and two things follow from that:
//   - an address there is no file for is answered "404 Not Found", even though the app would open;
//   - search engines and places that show links read a page as it is served, without running it.
// So every page gets a file of its own here: the app's page, with that page's title, words,
// picture and address in its head. What they say is written in src/site/pages.mjs.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { getMissingPageTitle, getPage, getPageTags, LANGUAGE_PAGES, LANGUAGES, SITE_NAME, SITE_ORIGIN } from '../src/site/pages.mjs';

const projectDir = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const distDir = path.join(projectDir, 'dist');
const basePath = readJson('app.json').expo.experiments?.baseUrl ?? '';
const siteUrl = `${SITE_ORIGIN}${basePath}/`;
// The numbered puzzles, as they were when the pictures for their link cards were made (`npm run make:puzzle-cards`).
const { puzzles } = readJson('scripts/puzzle-link-cards/cards.json');

// Counts up when the icons are drawn again: browsers keep a tab's icon for a long time.
const ICON_VERSION = 2;
const THEME_COLOR = '#C6E8F4';
const AUTHOR = { '@type': 'Person', '@id': 'https://nozomitaguchi.github.io/#person', name: 'nozomitaguchi', url: 'https://nozomitaguchi.github.io/' };

const exportedPath = path.join(distDir, 'index.html');
if (!fs.existsSync(exportedPath)) {
  fail(`${path.relative(projectDir, exportedPath)} was not found. Run the web export first.`);
}
const exportedPage = fs.readFileSync(exportedPath, 'utf8');
if (exportedPage.includes('rel="canonical"')) {
  fail('dist/index.html has been through this already. Run the web export again first.');
}

const written = [];
for (const place of ['/', ...LANGUAGES.map((language) => `/${language}`), '/play', '/game', '/puzzle', ...puzzles.map((puzzle) => `/p/${puzzle.number}`)]) {
  const page = getPage(place, { puzzles });
  writeFile(place === '/' ? 'index.html' : `${place.slice(1)}.html`, writePage(page));
  if (!fs.existsSync(path.join(distDir, page.picture.file))) {
    fail(`${page.picture.file} is not in the export: the link card of ${place} would have no picture.`);
  }
}

// Any other address is answered with this page. It is the app all the same, which shows what it
// makes of the address (src/components/missing-page.tsx).
writeFile('404.html', writeApp({ lang: 'ja', head: [`<title>${escape(getMissingPageTitle('ja'))}</title>`, '<meta name="robots" content="noindex" />'], withoutScript: { title: 'ページが見つかりません', words: ['Page not found.'], links: [['', `${SITE_NAME} / ${LANGUAGE_PAGES.en.siteName}`]] } }));

// The pages worth finding. A numbered puzzle is for sending to a friend, not for searching.
const listed = ['/', ...LANGUAGES.map((language) => `/${language}`), '/puzzle'];
writeFile('sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${listed.map((place) => `  <url><loc>${siteUrl}${place.slice(1)}</loc></url>`).join('\n')}\n</urlset>\n`);

console.log(`write-pages: wrote ${written.filter((file) => !file.startsWith('p/')).join(', ')}, and p/1.html to p/${puzzles.length}.html, for ${siteUrl}`);

/** The app's page as the page `page` of the site is served. */
function writePage(page) {
  const isLanding = page.canonicalPath === '/' || page.canonicalPath.slice(1) in LANGUAGE_PAGES;
  const head = [
    `<title>${escape(page.title)}</title>`,
    ...getPageTags(page, siteUrl).map(([kind, name, content]) => (kind === 'rel' ? `<link rel="${name}" href="${escape(content)}" />` : `<meta ${kind}="${name}" content="${escape(content)}" />`)),
    // The same page in the other languages; "/" goes by the visitor's own.
    ...(isLanding && !page.isGame ? [['x-default', ''], ...LANGUAGES.map((language) => [LANGUAGE_PAGES[language].tag, language])].map(([tag, place]) => `<link rel="alternate" hreflang="${tag}" href="${siteUrl}${place}" />`) : []),
    `<script type="application/ld+json">${JSON.stringify({ '@context': 'https://schema.org', '@graph': describePage(page, isLanding) }).replace(/</g, '\\u003c')}</script>`,
  ];
  const links = isLanding
    ? [['puzzle', getPage('/puzzle', { puzzles }).title], ...LANGUAGES.map((language) => [language, `${LANGUAGE_PAGES[language].siteName} (${LANGUAGE_PAGES[language].ownName})`])]
    : [['', `${SITE_NAME} / ${LANGUAGE_PAGES.en.siteName}`], ...(page.canonicalPath === '/puzzle' ? [] : [['puzzle', getPage('/puzzle', { puzzles }).title]])];
  return writeApp({ lang: page.lang, head, withoutScript: { title: page.title, words: [page.description], links } });
}

/** What a page is, for search engines that read it as data (https://schema.org). */
function describePage(page, isLanding) {
  const address = `${siteUrl}${page.canonicalPath.slice(1)}`;
  const app = {
    '@type': 'WebApplication',
    '@id': isLanding ? `${siteUrl}#app` : `${siteUrl}puzzle#app`,
    url: isLanding ? address : `${siteUrl}puzzle`,
    operatingSystem: 'Any',
    browserRequirements: 'JavaScript',
    isAccessibleForFree: true,
    isFamilyFriendly: true,
    offers: { '@type': 'Offer', price: '0', priceCurrency: 'JPY' },
    author: AUTHOR,
  };
  const picture = getPageTags(page, siteUrl).find(([, name]) => name === 'og:image')[2];
  const trail = (...steps) => ({
    '@type': 'BreadcrumbList',
    itemListElement: steps.map(([name, item], index) => ({ '@type': 'ListItem', position: index + 1, name, item })),
  });

  if (isLanding) {
    return [
      {
        ...app,
        name: page.siteName,
        alternateName: [...new Set(LANGUAGES.map((language) => LANGUAGE_PAGES[language].siteName))].filter((name) => name !== page.siteName),
        description: page.description,
        applicationCategory: 'EducationalApplication',
        inLanguage: LANGUAGES.map((language) => LANGUAGE_PAGES[language].tag),
        audience: { '@type': 'PeopleAudience', audienceType: '子ども', suggestedMinAge: 3 },
        image: picture,
      },
    ];
  }
  const puzzlePage = getPage('/puzzle', { puzzles });
  return [
    { ...app, name: `${SITE_NAME} パズル`, description: puzzlePage.description, applicationCategory: 'GameApplication', applicationSubCategory: 'PuzzleGame', isPartOf: { '@id': `${siteUrl}#app` }, image: picture },
    trail([SITE_NAME, siteUrl], ['パズル', `${siteUrl}puzzle`], ...(page.canonicalPath === '/puzzle' ? [] : [[page.title.split('｜')[0], address]])),
  ];
}

/** The app's page with `head` in its head, and with something to read where it does not run. */
function writeApp({ lang, head, withoutScript }) {
  const base = escape(basePath);
  const lines = [
    ...head,
    `<meta name="theme-color" content="${THEME_COLOR}" />`,
    `<link rel="icon" href="${base}/favicon.ico?v=${ICON_VERSION}" sizes="32x32" />`,
    `<link rel="icon" type="image/png" sizes="96x96" href="${base}/favicon.png?v=${ICON_VERSION}" />`,
    `<link rel="apple-touch-icon" sizes="180x180" href="${base}/apple-touch-icon.png?v=${ICON_VERSION}" />`,
    `<link rel="manifest" href="${base}/manifest.webmanifest" />`,
    `<meta name="apple-mobile-web-app-title" content="${SITE_NAME}" />`,
    '<meta name="mobile-web-app-capable" content="yes" />',
    '<meta name="apple-mobile-web-app-capable" content="yes" />',
  ];
  const words = [
    `<h1>${escape(withoutScript.title)}</h1>`,
    ...withoutScript.words.map((text) => `<p>${escape(text)}</p>`),
    '<p>あそぶには、ブラウザの JavaScript をオンにしてください。 Please turn on JavaScript to play.</p>',
    `<ul>${withoutScript.links.map(([place, name]) => `<li><a href="${base}/${place}">${escape(name)}</a></li>`).join('')}</ul>`,
  ];
  let html = exportedPage;
  html = replaceOnce(html, /<html lang="[^"]*">/, `<html lang="${lang}">`);
  html = replaceOnce(html, /[ \t]*<title>[^<]*<\/title>/, lines.map((line) => `    ${line}`).join('\n'));
  html = replaceOnce(html, /<noscript>[\s\S]*?<\/noscript>/, `<noscript>\n${words.map((line) => `      ${line}`).join('\n')}\n    </noscript>`);
  return html;
}

function replaceOnce(html, pattern, text) {
  if (!pattern.test(html)) {
    fail(`the exported page has no ${pattern} to write to. Has Expo changed its page?`);
  }
  // A function, so that a "$" in the text is only a "$".
  return html.replace(pattern, () => text);
}

function escape(text) {
  return text.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function writeFile(file, text) {
  const target = path.join(distDir, file);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, text);
  written.push(file);
}

function readJson(file) {
  return JSON.parse(fs.readFileSync(path.join(projectDir, file), 'utf8'));
}

function fail(message) {
  console.error(`write-pages: ${message}`);
  process.exit(1);
}

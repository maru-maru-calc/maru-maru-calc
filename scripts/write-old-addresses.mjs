// Leads the site's old addresses to its new ones. Run by `npm run export:web`.
//
// Until the end of 2026 the site stood one step lower, under /maru-maru-calc/. Links to it
// are in posts, in chats and in bookmarks, and none of them may break:
//   - the old address of a page goes straight on to the page, and takes along what follows "?"
//     and "#" (it may be a puzzle somebody made). Places that show links read it without running
//     it, so it has the page's link card too;
//   - the old address of a link card's picture has the picture: a place that showed a link once
//     may ask for it again;
//   - public/maru-maru-calc/ has what is only there for the old address.
// Anything else under it is answered with 404.html, where the app finds the page that was meant.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { getPage, getPagePaths, OLD_SITE_PATH } from '../src/site/pages.mjs';
import { escape, writePageTags } from './page-html.mjs';

const projectDir = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const distDir = path.join(projectDir, 'dist');
const oldDir = path.join(distDir, OLD_SITE_PATH);
const { puzzles } = JSON.parse(fs.readFileSync(path.join(projectDir, 'scripts/puzzle-link-cards/cards.json'), 'utf8'));

const paths = getPagePaths(puzzles);
for (const place of paths) {
  const page = getPage(place, { puzzles });
  const file = path.join(oldDir, place === '/' ? 'index.html' : `${place}.html`);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, writeSignpost(page));

  const picture = path.join(oldDir, page.picture.file);
  fs.mkdirSync(path.dirname(picture), { recursive: true });
  fs.copyFileSync(path.join(distDir, page.picture.file), picture);
}
console.log(`write-old-addresses: wrote ${paths.length} pages under ${OLD_SITE_PATH}/ that lead on to the site`);

/** What stands at a page's old address. */
function writeSignpost(page) {
  const lines = [
    '<meta charset="utf-8" />',
    // First of all, before anything is shown.
    `<script>location.replace(${JSON.stringify(page.path)} + location.search + location.hash);</script>`,
    `<noscript><meta http-equiv="refresh" content="0; url=${page.path}" /></noscript>`,
    '<meta name="viewport" content="width=device-width, initial-scale=1" />',
    `<title>${escape(page.title)}</title>`,
    ...writePageTags(page),
    '<style>html { background: #C6E8F4; }</style>',
  ];
  return `<!DOCTYPE html>
<html lang="${page.lang}">
  <head>
${lines.map((line) => `    ${line}`).join('\n')}
  </head>
  <body>
    <noscript><a href="${page.path}">${escape(page.title)}</a></noscript>
  </body>
</html>
`;
}

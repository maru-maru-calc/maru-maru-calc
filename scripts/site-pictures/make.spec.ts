// Makes the site's own pictures from their drawings (drawings.ts) and puts them into public/:
//   favicon.ico, favicon.png     the icon on a browser's tab
//   apple-touch-icon.png         the icon on an iPhone's home screen
//   ogp/<language>.jpg           the card that a link to the landing page shows
// Run it with `npm run make:site-pictures` when a drawing or the words on the cards change, look
// at what it made, and commit it. Then count up ICON_VERSION (scripts/write-pages.mjs) or
// CARD_VERSION (src/site/pages.mjs): the old picture is kept for long under the old address.
import fs from 'node:fs';
import path from 'node:path';

import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

import { LANGUAGE_PAGES, LANGUAGES } from '../../src/site/pages.mjs';
import { CARD_HEIGHT, CARD_WIDTH, drawHomeScreenIcon, drawLandingCard, drawTabIcon, getCardFace } from './drawings';

// `npm run` starts it in the project's folder.
const publicDir = path.join(process.cwd(), 'public');

/** `drawing` as a PNG picture `size` points wide and high. */
async function makeIcon(page: Page, drawing: string, size: number) {
  await page.setViewportSize({ width: size, height: size });
  await page.setContent(`<style>body { margin: 0; } svg { display: block; width: ${size}px; height: ${size}px; }</style>${drawing}`);
  return page.screenshot({ omitBackground: true, clip: { x: 0, y: 0, width: size, height: size } });
}

/** An .ico file: a list of pictures (here PNG), each with its size and where in the file it begins. */
function packIco(pictures: Array<{ size: number; png: Buffer }>) {
  const header = Buffer.alloc(6 + 16 * pictures.length);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(pictures.length, 4);
  let offset = header.length;
  pictures.forEach(({ size, png }, index) => {
    const entry = 6 + 16 * index;
    header.writeUInt8(size, entry);
    header.writeUInt8(size, entry + 1);
    header.writeUInt16LE(1, entry + 4);
    header.writeUInt16LE(32, entry + 6);
    header.writeUInt32LE(png.length, entry + 8);
    header.writeUInt32LE(offset, entry + 12);
    offset += png.length;
  });
  return Buffer.concat([header, ...pictures.map(({ png }) => png)]);
}

test('make the icons', async ({ page }) => {
  const tabIcons = [];
  for (const size of [16, 32, 48]) {
    tabIcons.push({ size, png: await makeIcon(page, drawTabIcon(), size) });
  }
  fs.writeFileSync(path.join(publicDir, 'favicon.ico'), packIco(tabIcons));
  // Search engines ask for a multiple of 48.
  fs.writeFileSync(path.join(publicDir, 'favicon.png'), await makeIcon(page, drawTabIcon(), 96));
  fs.writeFileSync(path.join(publicDir, 'apple-touch-icon.png'), await makeIcon(page, drawHomeScreenIcon(), 180));
});

for (const language of LANGUAGES) {
  test(`make the link card in ${LANGUAGE_PAGES[language].ownName}`, async ({ page }) => {
    const words = LANGUAGE_PAGES[language];
    await page.setViewportSize({ width: CARD_WIDTH, height: CARD_HEIGHT });
    await page.setContent(drawLandingCard(words), { waitUntil: 'networkidle' });
    // Without its face (no network, say) the card would come out in whatever there is.
    const isFaceThere = await page.evaluate(
      async ([face, text]) => {
        const loaded = await Promise.all([700, 800, 900].map((weight) => document.fonts.load(`${weight} 40px "${face}"`, text)));
        await document.fonts.ready;
        return loaded.some((faces) => faces.length > 0) && document.fonts.check(`900 40px "${face}"`, text);
      },
      [getCardFace(words), `${words.siteName}${words.cardLead}${words.cardNote}`],
    );
    expect(isFaceThere, `the face "${getCardFace(words)}"`).toBe(true);
    // The words stay clear of the bowl and the clownfish.
    const right = await page.evaluate(() =>
      Math.max(
        ...Array.from(document.querySelectorAll('h1, p, small'), (element) => {
          const range = document.createRange();
          range.selectNodeContents(element);
          return range.getBoundingClientRect().right;
        }),
      ),
    );
    expect(right).toBeLessThan(700);
    fs.mkdirSync(path.join(publicDir, 'ogp'), { recursive: true });
    await page.screenshot({ path: path.join(publicDir, 'ogp', `${language}.jpg`), type: 'jpeg', quality: 90, clip: { x: 0, y: 0, width: CARD_WIDTH, height: CARD_HEIGHT } });
  });
}

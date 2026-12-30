// The drawings behind the site's own pictures: the icon as a browser's tab shows it, and the card
// that a link to the landing page shows where links are posted. They are written as SVG and HTML,
// in plain text; make.spec.ts turns them into picture files with a browser.
import fs from 'node:fs';
import path from 'node:path';

import type { LanguagePage } from '../../src/site/pages.mjs';

const projectDir = process.cwd();

export const CARD_WIDTH = 1200;
export const CARD_HEIGHT = 630;

const INK = '#12334A';
const ACCENT = '#0276B5';

/**
 * The icon for a browser's tab, where it is 16 to 32 points big: the gold maru and the bubble of
 * the app's icon (assets/icon-marumaru.svg), as large as they will go, with firm outlines and no
 * ground behind them. The app's icon itself, made that small, is two pale dots.
 */
export function drawTabIcon() {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
  <defs>
    <radialGradient id="maru" cx=".36" cy=".32" r=".72"><stop offset="0" stop-color="#FFF3B0"/><stop offset=".55" stop-color="#FBD65A"/><stop offset="1" stop-color="#D9A21B"/></radialGradient>
    <radialGradient id="bubble" cx=".36" cy=".32" r=".72"><stop offset="0" stop-color="#F2FCFF"/><stop offset=".5" stop-color="#9FE0FB"/><stop offset="1" stop-color="#3DB4EE"/></radialGradient>
  </defs>
  <circle cx="22" cy="32" r="20" fill="url(#maru)" stroke="#B9861A" stroke-width="3.5"/>
  <circle cx="15.5" cy="24.5" r="5" fill="#fff" fill-opacity=".8"/>
  <circle cx="42" cy="32" r="20" fill="url(#bubble)" fill-opacity=".88" stroke="#1E93D6" stroke-width="3.5"/>
  <circle cx="35.5" cy="24.5" r="5" fill="#fff" fill-opacity=".9"/>
</svg>`;
}

/** The app's icon for a home screen that cuts the corners off itself (iOS): the ground goes to the edges, and the maru and the bubble are a little larger and in the middle. */
export function drawHomeScreenIcon() {
  const icon = fs.readFileSync(path.join(projectDir, 'assets', 'icon-marumaru.svg'), 'utf8');
  const squared = icon.replace(' rx="200"', '').replace('<g filter="url(#shadow)">', '<g filter="url(#shadow)" transform="translate(512 512) scale(1.12) translate(-530 -520)">');
  if (squared === icon || squared.includes('rx="200"') || !squared.includes('scale(1.12)')) {
    throw new Error('assets/icon-marumaru.svg is not drawn the way drawHomeScreenIcon expects.');
  }
  return squared;
}

const GOLD_RIM = '#C9992B';
// The bowl: an arc, open at the top. Angles are measured from its lowest point.
const BOWL = { x: 930, y: 246, radius: 250, openAt: 78, thickness: 16 };
const MARU = 28;

/** A place on a ring around the bowl's middle, `inwards` from the bowl's own line. */
function onBowl(degrees: number, inwards = 0): [number, number] {
  const angle = (degrees * Math.PI) / 180;
  const radius = BOWL.radius - inwards;
  return [round(BOWL.x + radius * Math.sin(angle)), round(BOWL.y + radius * Math.cos(angle))];
}

function round(value: number) {
  return Math.round(value * 10) / 10;
}

function drawMaru([x, y]: [number, number], radius: number) {
  return `<circle cx="${x}" cy="${y}" r="${radius}" fill="url(#maru)" stroke="${GOLD_RIM}" stroke-width="${round(radius * 0.13)}"/><circle cx="${round(x - radius * 0.34)}" cy="${round(y - radius * 0.36)}" r="${round(radius * 0.24)}" fill="#fff" fill-opacity=".75"/>`;
}

/** One of the bubbles that drift through the water. */
function drawDriftingBubble([x, y, radius]: [number, number, number]) {
  return `<circle cx="${x}" cy="${y}" r="${radius}" fill="rgba(255,255,255,.26)" stroke="rgba(125,211,252,.55)" stroke-width="${Math.max(3, round(radius / 6))}"/><circle cx="${round(x - radius * 0.36)}" cy="${round(y - radius * 0.36)}" r="${round(radius * 0.22)}" fill="rgba(255,255,255,.7)"/>`;
}

function drawCreature(name: string, x: number, y: number, width: number, isTurned = false) {
  const drawing = fs.readFileSync(path.join(projectDir, 'assets', 'creatures', `${name}.svg`)).toString('base64');
  return `<image href="data:image/svg+xml;base64,${drawing}" x="${x}" y="${y}" width="${width}"${isTurned ? ` transform="translate(${2 * x + width} 0) scale(-1 1)"` : ''}/>`;
}

/** The scene on the card: eight maru in the bowl, and a bubble with five more about to fall in. */
function drawScene() {
  const [startX, startY] = onBowl(BOWL.openAt);
  const [endX, endY] = onBowl(-BOWL.openAt);
  const onTheBowl = BOWL.thickness / 2 + MARU + 1;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${CARD_WIDTH}" height="${CARD_HEIGHT}" viewBox="0 0 ${CARD_WIDTH} ${CARD_HEIGHT}">
  <defs>
    <linearGradient id="water" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#DDF4FC"/><stop offset=".55" stop-color="#C6E8F4"/><stop offset="1" stop-color="#AFDDF0"/></linearGradient>
    <radialGradient id="maru" cx=".36" cy=".32" r=".74"><stop offset="0" stop-color="#FFF7C7"/><stop offset=".6" stop-color="#FDE07A"/><stop offset="1" stop-color="#E3B740"/></radialGradient>
    <radialGradient id="air" cx=".36" cy=".32" r=".72"><stop offset="0" stop-color="#fff" stop-opacity=".75"/><stop offset=".55" stop-color="#E3F7FF" stop-opacity=".5"/><stop offset="1" stop-color="#8FD8FB" stop-opacity=".55"/></radialGradient>
  </defs>
  <rect width="${CARD_WIDTH}" height="${CARD_HEIGHT}" fill="url(#water)"/>
  <path d="M0 ${CARD_HEIGHT} v-62 c120 -46 230 -38 330 0 s230 46 330 8 s260 -56 540 -10 v64z" fill="#99F6E4" fill-opacity=".3"/>
  ${([[640, 66, 24], [690, 566, 34], [24, 470, 40], [420, 74, 17], [560, 548, 15], [1120, 60, 18]] as Array<[number, number, number]>).map(drawDriftingBubble).join('\n  ')}
  <path d="M ${startX} ${startY} A ${BOWL.radius} ${BOWL.radius} 0 0 1 ${endX} ${endY}" fill="none" stroke="#7DD3FC" stroke-width="${BOWL.thickness}" stroke-linecap="round"/>
  ${[-14.6, 0.2].map((degrees) => drawMaru(onBowl(degrees, onTheBowl + 49), MARU)).join('\n  ')}
  ${[-36.5, -21.9, -7.3, 7.3, 21.9, 36.5].map((degrees) => drawMaru(onBowl(degrees, onTheBowl), MARU)).join('\n  ')}
  <circle cx="${BOWL.x}" cy="106" r="86" fill="url(#air)" stroke="#7DD3FC" stroke-width="7"/>
  ${([[930, 136], [892, 112], [968, 112], [907, 75], [953, 75]] as Array<[number, number]>).map((place) => drawMaru(place, 20)).join('\n  ')}
  <ellipse cx="876" cy="56" rx="21" ry="10" transform="rotate(-38 876 56)" fill="#fff" fill-opacity=".85"/>
  <rect x="957" y="136" width="68" height="56" rx="28" fill="#fff" stroke="#BAE6FD" stroke-width="4"/>
  <text x="991" y="179" text-anchor="middle" font-family="Helvetica, Arial, sans-serif" font-weight="900" font-size="42" fill="${INK}">5</text>
  ${drawCreature('clownfish', 716, 120, 106, true)}
  ${drawCreature('blue-tang', 1060, 176, 112)}
  ${drawCreature('mermaid-singing', 982, 438, 204)}
</svg>`;
}

/** The faces the words are set in. They are fetched from Google Fonts while the pictures are made. */
const FACES: Record<string, string> = { 'zh-Hans': 'Noto Sans SC', 'zh-Hant': 'Noto Sans TC', ko: 'Noto Sans KR' };

export function getCardFace(page: LanguagePage) {
  return FACES[page.tag] ?? 'M PLUS Rounded 1c';
}

/** The link card of the landing page in one language, as a page of 1200 by 630. Nothing that matters is at the lower left: some places lay the page's title over it. */
export function drawLandingCard(page: LanguagePage) {
  const face = getCardFace(page);
  // "まるまる電卓" is one line; "Marumaru Calculator" is two.
  const lines = page.siteName.split(' ');
  return `<!doctype html>
<html lang="${page.tag}">
<head>
<meta charset="utf-8">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=${face.replace(/ /g, '+')}:wght@700;800;900&display=block">
<style>
  body { margin: 0; width: ${CARD_WIDTH}px; height: ${CARD_HEIGHT}px; position: relative; overflow: hidden; color: ${INK}; font-family: '${face}'; white-space: nowrap; }
  svg { position: absolute; left: 0; top: 0; }
  .mark { left: 70px; top: 40px; width: 118px; height: 118px; }
  .words { position: absolute; left: 72px; top: ${lines.length > 1 ? 156 : 182}px; }
  h1 { margin: 0; font-size: ${lines.length > 1 ? 92 : 100}px; line-height: 1.12; font-weight: 900; letter-spacing: -0.01em; }
  p { margin: ${lines.length > 1 ? 20 : 26}px 0 0; font-size: 50px; line-height: 1.2; font-weight: 800; color: ${ACCENT}; }
  small { display: block; margin-top: 20px; font-size: 28px; line-height: 1.3; font-weight: 700; color: #3C6680; }
</style>
</head>
<body>
${drawScene()}
${drawTabIcon().replace('<svg ', '<svg class="mark" ').replace(/id="maru"/, 'id="mark-maru"').replace(/id="bubble"/, 'id="mark-bubble"').replace('url(#maru)', 'url(#mark-maru)').replace('url(#bubble)', 'url(#mark-bubble)')}
<div class="words"><h1>${lines.join('<br>')}</h1><p>${page.cardLead}</p><small>${page.cardNote}</small></div>
</body>
</html>`;
}

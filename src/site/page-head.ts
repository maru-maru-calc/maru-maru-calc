// The head of the page in the browser: its title and the tags that share buttons read.
//
// Every page is served with a head of its own (scripts/write-pages.mjs). The app then goes from
// one page to another without loading it, and the head has to go along. The address in it
// (rel="canonical") matters most: it is what the share button of a phone's browser sends, and not
// what stands in the address bar.
import { PUZZLE_GAME_STAGES } from '@/game/puzzle-game';
import { getA11yLocale } from '@/i18n/a11y-label';

import { SITE_URL } from './address';
import { getMissingPageTitle, getPage, getPageTags, LANGUAGE_PAGES } from './pages.mjs';
import { getVisitorLanguage } from './visitor-language';

/** The numbered puzzles, as pages.mjs asks for them. */
export const PUZZLES = PUZZLE_GAME_STAGES.map((stage) => ({ goal: stage.target, bubbles: stage.bubbleCounts }));

/** Sets the head for the page at `path`. Returns what is to be called when that page is left. */
export function setPageHead(path: string): () => void {
  const language = getVisitorLanguage();
  const page = getPage(path, { language, puzzles: PUZZLES });
  if (!page) {
    document.documentElement.lang = LANGUAGE_PAGES[language].tag;
    document.title = getMissingPageTitle(language);
    setTag('name', 'robots', 'noindex');
    document.head.querySelector('link[rel="canonical"]')?.remove();
    return () => {};
  }

  document.documentElement.lang = page.isGame ? getA11yLocale() : page.lang;
  document.title = page.title;
  for (const [kind, name, content] of getPageTags(page, SITE_URL)) {
    setTag(kind, name, content);
  }

  // A puzzle somebody made is told after "?" ("/puzzle?m=..."), and has to be in the address that
  // is sent on. Search engines are to know the one page only, so it is put there when the page is
  // touched, which they never do.
  const { search } = window.location;
  if (path !== '/puzzle' || !new URLSearchParams(search).has('m')) {
    return () => {};
  }
  const addMadePuzzle = () => setTag('rel', 'canonical', `${SITE_URL}puzzle${search}`);
  window.addEventListener('pointerdown', addMadePuzzle, { once: true, capture: true });
  return () => window.removeEventListener('pointerdown', addMadePuzzle, { capture: true });
}

function setTag(kind: 'name' | 'property' | 'rel', name: string, content: string) {
  const isLink = kind === 'rel';
  let element = document.head.querySelector(`${isLink ? 'link' : 'meta'}[${kind}="${name}"]`);
  if (!element) {
    element = document.createElement(isLink ? 'link' : 'meta');
    element.setAttribute(kind, name);
    document.head.appendChild(element);
  }
  element.setAttribute(isLink ? 'href' : 'content', content);
}

// What a page says about itself (src/site/pages.mjs), as HTML.
import { getPageTags } from '../src/site/pages.mjs';

/** The tags of a page's head that search engines, link cards and share buttons read. */
export function writePageTags(page) {
  return getPageTags(page).map(([kind, name, content]) => (kind === 'rel' ? `<link rel="${name}" href="${escape(content)}" />` : `<meta ${kind}="${name}" content="${escape(content)}" />`));
}

/** A text as it is written in HTML. */
export function escape(text) {
  return text.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

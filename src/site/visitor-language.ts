import { Platform } from 'react-native';

import { chooseLanguage } from './pages.mjs';
import type { Language } from './pages.mjs';

/** The language to greet this visitor in: their browser's, as far as the site is written in it. A native build has none to ask; the app itself is Japanese. */
export function getVisitorLanguage(): Language {
  if (Platform.OS !== 'web' || typeof navigator === 'undefined') {
    return 'ja';
  }
  return chooseLanguage(navigator.languages?.length ? navigator.languages : [navigator.language]);
}

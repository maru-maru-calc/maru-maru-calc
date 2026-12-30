import { SITE_ORIGIN } from './pages.mjs';

/** What stands before every path of the site ("/maru-maru-calc"); nothing while the app is being worked on. */
export const BASE_PATH = __DEV__ ? '' : process.env.EXPO_BASE_URL ?? '';

/** The site's address, with the "/" at its end. */
export const SITE_URL = `${SITE_ORIGIN}${BASE_PATH}/`;

import puzzleCards from '../puzzle-link-cards/playwright.config';

// Not a test run: `npm run make:site-pictures` draws with Playwright's browser, set up as it is
// for the puzzles' link cards.
export default { ...puzzleCards, testDir: '.' };

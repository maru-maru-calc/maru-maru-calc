// The app's settings are in app.json. This adds one thing to them, for the build for YouTube only.
//
// The web site stands at the top of its address, so there a file is "/assets/...". YouTube serves
// the game from an address the game does not know, where every path has to be relative. For that,
// its build is made for a path that is found nowhere else, and scripts/build-youtube.js then
// writes "here" in its place.
const YOUTUBE_BASE_PATH = '/marumaru-youtube';

module.exports = ({ config }) => (process.env.MARUMARU_TARGET === 'youtube' ? { ...config, experiments: { ...config.experiments, baseUrl: YOUTUBE_BASE_PATH } } : config);
module.exports.YOUTUBE_BASE_PATH = YOUTUBE_BASE_PATH;

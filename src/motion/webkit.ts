/**
 * Whether a browser that names itself like this is made of WebKit: Safari, and every browser on
 * an iPhone or iPad (Chrome and Firefox there are WebKit under another name).
 *
 * Chrome and the browsers made from it name WebKit too, for old times' sake, but they always say
 * "Chrome/" as well.
 */
export function isWebKit(userAgent: string): boolean {
  return /AppleWebKit\//.test(userAgent) && !/Chrome\//.test(userAgent);
}

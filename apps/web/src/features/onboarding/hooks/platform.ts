/**
 * iOS Safari clears a site's storage after about a week without a visit unless the site
 * is added to the Home Screen. The reveal shows a short card about that, only on iPhone
 * or iPad in the browser (wave 2 brief 1.3).
 *
 * `navigator.standalone` exists only in Safari on iOS and iPadOS: false in the browser,
 * true when opened from the Home Screen. iPadOS reports a Mac user agent, so a Mac with
 * touch points counts as an iPad.
 */
export interface NavigatorLike {
  userAgent: string;
  maxTouchPoints?: number;
  standalone?: boolean;
}

export function isIosSafariInBrowser(nav: NavigatorLike): boolean {
  const ua = nav.userAgent;
  const iPhoneOrIPad =
    /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && (nav.maxTouchPoints ?? 0) > 1);
  // Other browsers on iOS (Chrome, Firefox, Edge) name themselves and cannot add to the Home Screen the same way.
  const otherBrowser = /CriOS|FxiOS|EdgiOS|OPiOS/.test(ua);
  return iPhoneOrIPad && !otherBrowser && nav.standalone === false;
}

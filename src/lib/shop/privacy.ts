/** Store pages and private order links must never be measured, including on an existing opt-in. */
export function isShopPath(raw = typeof window === 'undefined' ? '' : window.location.pathname) {
  let path=raw.split(/[?#]/,1)[0];
  try { path=decodeURIComponent(path); } catch { /* Still guard a malformed shop URL. */ }
  return /^\/(?:app\/)?butik(?:\/|$)/i.test(path);
}
export function standaloneShop(raw = typeof window === 'undefined' ? '' : window.location.pathname) {
  return /^\/butik(?:\/(?:angra|villkor|integritet|vara\/[a-z\d_-]+))?\/?$/i.test(raw.split(/[?#]/,1)[0]);
}

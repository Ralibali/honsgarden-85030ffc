/** Products outside the scope of automatic poultry/garden shopping suggestions. */
const EXCLUDED_PRODUCT_TERMS = /\b(?:bultpistol\w*|avlivning\w*|slakt|slaktning\w*|slaktutrustning\w*|slaktkniv\w*|slakttratt\w*|fjaderplockmaskin\w*|fjaderplockare\w*|pistol\w*|luftgevar\w*|gevar\w*|ammunition\w*|hagelpatron\w*|lostpatron\w*|rattgift\w*|musgift\w*|gnagargift\w*|bekampningsmedel\w*|insektsmedel\w*|kvalstermedel\w*|avmaskningsmedel\w*|antibiotika\w*|lakemedel\w*|veterinarmedicin\w*)\b/;

export function isSuitableAutomaticAffiliateProduct(...details: Array<string | null | undefined>): boolean {
  const text = details.filter(Boolean).join(' ').toLowerCase()
    .replace(/&ouml;/g, 'o').replace(/&aring;|&auml;/g, 'a')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, ' ');
  return !EXCLUDED_PRODUCT_TERMS.test(text);
}

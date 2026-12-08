/*
 * Newbi logo artwork for cards that have no picture yet (public/brand/thumbs,
 * 16:9 like the card's hero). The same title always gets the same design, so a
 * card doesn't change look between visits. A stand-in until every listing has
 * its own poster.
 */
export const BRAND_THUMBS = [1, 2, 3, 4, 5, 6, 7, 8].map(n => `/brand/thumbs/newbi-thumb-${n}.svg`);

export const brandThumb = (seed = '') => {
    let h = 0;
    for (const ch of String(seed)) h = (h * 31 + ch.codePointAt(0)) >>> 0;
    return BRAND_THUMBS[h % BRAND_THUMBS.length];
};

export const isBrandThumb = (src) => typeof src === 'string' && src.startsWith('/brand/thumbs/');

/*
 * The first screens' lists, already on their way: index.html asks for them while the
 * app's code is still downloading. Each answer is used once; after that (or on a page
 * index.html didn't do it for) it's an ordinary request. Resolves to the JSON, or null.
 */
export const getJson = async (url) => {
    const early = typeof window !== 'undefined' ? window.__nbEarly?.[url] : null;
    if (early) {
        delete window.__nbEarly[url];
        const data = await early;
        if (data) return data;
    }
    try {
        const r = await fetch(url);
        return r.ok ? await r.json() : null;
    } catch {
        return null;
    }
};

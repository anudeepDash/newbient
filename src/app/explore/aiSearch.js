import { auth } from '../../lib/firebase';
import { t } from '../../i18n';
import { toAiItem } from './exploreItems';

/*
 * Explore's smart search: sends what the person typed or said, with the
 * listings on screen, to /api/ai (action explore-search). The server picks
 * from those listings only and says why each fits.
 * An artist can be an answer too (artists: [{ key, why }], keys as on the Artists page).
 * Resolves to { ok: true, reply, picks: [{ key, why }], artists } or { ok: false, error }.
 */
export async function askNewbi({ query, items, city = '' }) {
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = controller ? setTimeout(() => controller.abort(), 25000) : null;
    try {
        const headers = { 'Content-Type': 'application/json' };
        const token = await auth?.currentUser?.getIdToken?.().catch(() => null);
        if (token) headers.Authorization = `Bearer ${token}`;
        const now = new Date();
        const today = new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
        const res = await fetch('/api/ai', {
            method: 'POST',
            headers,
            body: JSON.stringify({ action: 'explore-search', query, city, today, items: items.slice(0, 80).map(toAiItem) }),
            signal: controller?.signal,
        });
        let data = null;
        try { data = await res.json(); } catch { /* not JSON */ }
        if (res.ok && data?.success) return { ok: true, reply: data.reply || '', picks: data.picks || [], artists: data.artists || [] };
        // The server's own words for limits; anything else gets the plain fallback line.
        const said = [400, 413, 429].includes(res.status) && data?.error;
        return { ok: false, error: said || t('Smart search is busy right now. Showing plain results instead.') };
    } catch {
        return { ok: false, error: t('Smart search is busy right now. Showing plain results instead.') };
    } finally {
        if (timer) clearTimeout(timer);
    }
}

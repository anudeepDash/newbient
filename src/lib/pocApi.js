import { auth } from './firebase';
import { adminUrl } from '../app/host';

/*
 * Campaign POC calls (api/_lib/campaignPocs.js through api/creator-join.js):
 * the founder's "Client access" sheet and the POC's review page. The server
 * checks the role, the list and the campaign on every call.
 *
 * Resolves to { ok: true, data } or { ok: false, status, code, error, field }.
 */
export async function callPoc(action, body = {}) {
    // Dev server only: made-up clients for the stand-in account (src/dev/sampleClient.js).
    if (import.meta.env.DEV && action.startsWith('client-') && sessionStorage.getItem('nb-preview-account')) return (await import('../dev/sampleClient.js')).answer(action, body);
    try {
        // After a reload the session comes back a moment after the page: wait for it,
        // or the first call goes out signed out.
        if (auth?.authStateReady) await auth.authStateReady().catch(() => {});
        const token = await auth?.currentUser?.getIdToken?.().catch(() => null);
        const res = await fetch(`/api/creator-join?action=${encodeURIComponent(action)}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
            body: JSON.stringify({ ...body, action }),
        });
        let data = null;
        try { data = await res.json(); } catch { /* not JSON */ }
        if (res.ok && data?.success) return { ok: true, data };
        return { ok: false, status: res.status, code: data?.code || null, error: data?.error || 'Something went wrong. Please try again.', field: data?.field || null };
    } catch {
        return { ok: false, status: 0, code: 'offline', error: 'Check your connection and try again.' };
    }
}

/* The review page a POC opens, on admin.newbi.live in production. */
export const reviewPath = (campaignId) => (campaignId ? `/admin/review/${encodeURIComponent(campaignId)}` : '/admin/review');
export const reviewUrl = (campaignId) => {
    const url = adminUrl(reviewPath(campaignId));
    return /^https?:/.test(url) ? url : `${window.location.origin}${url}`;
};

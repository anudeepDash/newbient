import { auth } from './firebase';

/*
 * The browser side of /api/forms?type=shows (api/_lib/showListings.js, shows
 * sold on other apps) and ?type=squads (api/_lib/squads.js). Resolves to { ok: true, data } or { ok: false, code, error }.
 */
const call = async (type, action, body, { method = 'POST', query, timeoutMs = 20000 } = {}) => {
    try {
        const headers = { 'Content-Type': 'application/json' };
        if (auth?.authStateReady) await auth.authStateReady().catch(() => {});
        const token = await auth?.currentUser?.getIdToken?.().catch(() => null);
        if (token) headers.Authorization = `Bearer ${token}`;
        const res = await fetch(`/api/forms?${new URLSearchParams({ type, action, ...(query || {}) })}`, {
            method, headers, body: method === 'POST' ? JSON.stringify(body || {}) : undefined, signal: AbortSignal.timeout?.(timeoutMs),
        });
        const data = await res.json().catch(() => null);
        if (res.ok && data?.success) return { ok: true, data };
        return { ok: false, code: data?.code || 'ERROR', error: data?.error || 'That didn’t work. Please try again.' };
    } catch {
        return { ok: false, code: 'OFFLINE', error: 'Check your connection and try again.' };
    }
};

export const showsApi = (action, body, opts) => call('shows', action, body, opts);

export const squadsApi = async (action, body, opts) => {
    // Dev server with the stand-in account (src/dev/preview.js): squads kept in this tab, nothing saved.
    if (import.meta.env.DEV && sessionStorage.getItem('nb-preview-account')) return (await import('../dev/sampleSquads.js')).answer(action, body, opts);
    return call('squads', action, body, opts);
};

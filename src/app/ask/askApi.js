import { auth } from '../../lib/firebase';

/*
 * Asks the server for Newbi's answer (api/_lib/askNewbi.js). It only chooses from
 * `items` and says why; the app fills in the rest (./localAnswer completeAnswer).
 * → { ok: true, answer } | { ok: false, limit: 'day' | 'burst' | null }
 * Never throws: when there's no answer the app gives its own.
 */
const remembered = new Map();
// The server said the AI isn't switched on: not asked again until the app is reopened.
let off = false;

export async function askServer({ q, items, earlier = [], city = '', roles = [], today }) {
    const key = JSON.stringify([q.toLowerCase(), city, roles, today, items.map(i => i.key), earlier.map(e => e.q)]);
    if (remembered.has(key)) return { ok: true, answer: remembered.get(key) };
    if (off) return { ok: false, limit: null };
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = controller ? setTimeout(() => controller.abort(), 17000) : null;
    try {
        const headers = { 'Content-Type': 'application/json' };
        const token = await auth?.currentUser?.getIdToken?.().catch(() => null);
        if (token) headers.Authorization = `Bearer ${token}`;
        const res = await fetch('/api/ai', {
            method: 'POST',
            headers,
            body: JSON.stringify({ action: 'ask-newbi', q, items, earlier, city, roles, today }),
            signal: controller?.signal,
        });
        let data = null;
        try { data = await res.json(); } catch { /* not JSON */ }
        if (res.ok && data?.success && data.answer) {
            if (remembered.size > 40) remembered.clear();
            remembered.set(key, data.answer);
            return { ok: true, answer: data.answer };
        }
        if (res.status === 404) off = true;
        return { ok: false, limit: res.status === 429 ? data?.limit || 'burst' : null };
    } catch {
        return { ok: false, limit: null };
    } finally {
        if (timer) clearTimeout(timer);
    }
}

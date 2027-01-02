import { auth } from '../../lib/firebase';

/*
 * Asks the server for Newbi's answer (api/_lib/askNewbi.js). It only chooses from
 * `items` and says why; the app fills in the rest (./localAnswer completeAnswer).
 * found: how many things on the list answered it as asked, for the team's report.
 * → { ok: true, answer } | { ok: false, limit: 'day' | 'burst' | 'paused' | null }
 * Never throws: when there's no answer the app gives its own.
 */
const remembered = new Map();
// The server said the AI isn't switched on: not asked again until the app is reopened.
let off = false;

export async function askServer({ q, items, earlier = [], city = '', roles = [], today, people = null, found = null }) {
    const key = JSON.stringify([q.toLowerCase(), city, roles, today, people, items.map(i => i.key), earlier.map(e => e.q)]);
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
            body: JSON.stringify({ action: 'ask-newbi', q, items, earlier, city, roles, today, people, found }),
            signal: controller?.signal,
        });
        let data = null;
        try { data = await res.json(); } catch { /* not JSON */ }
        if (res.ok && data?.success && data.answer) {
            if (remembered.size > 40) remembered.clear();
            remembered.set(key, { ...data.answer, by: data.by || 'ai' });
            return { ok: true, answer: { ...data.answer, by: data.by || 'ai' }, points: Number(data.points) || 0 };
        }
        if (res.status === 404) off = true;
        return { ok: false, limit: res.status === 429 ? data?.limit || 'burst' : null, points: Number(data?.points) || 0 };
    } catch {
        return { ok: false, limit: null };
    } finally {
        if (timer) clearTimeout(timer);
    }
}

/*
 * A question the app answered by itself (./needsAi), for the team's report and the day's
 * points. No AI is asked and no list is sent. → points just given, 0 when it can't be reached.
 */
export async function noteAnswered({ q, city = '', layout = null, topic = null, found = null }) {
    if (off) return 0;
    try {
        const token = await auth?.currentUser?.getIdToken?.().catch(() => null);
        const res = await fetch('/api/ai', { method: 'POST', headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: JSON.stringify({ action: 'ask-newbi', alone: true, q, city, layout, topic, found }), keepalive: true });
        if (res.status === 404) off = true;
        const data = res.ok ? await res.json() : null;
        return Number(data?.points) || 0;
    } catch {
        return 0;
    }
}

/* "Spot on" or "Not quite" under an answer: counted on the server by day and by who answered, with nothing about the question or the person. */
export const sendFeedback = ({ good, by }) => {
    if (off) return;
    fetch('/api/ai', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'ask-feedback', good: Boolean(good), by }), keepalive: true }).catch(() => {});
};

/* Something the phone answered by itself ('brief'), or a tap on an answer ('open', 'book'): counted, never what it was about (api/_lib/askReport.js COUNTED). */
export const countAsk = (what) => {
    if (off) return;
    fetch('/api/ai', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'ask-count', what }), keepalive: true }).catch(() => {});
};

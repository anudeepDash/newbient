/*
 * The gate scanner's decisions that don't need a camera or a screen, kept here
 * so they can be tested: reading a code, what a failed passes-API answer means,
 * and how long the camera ignores a pass it just read.
 */

// Same reading as store.scanTicket and the passes API (plus pass links, /p/REF).
export const refFromCode = (raw) => {
    let text = String(raw || '').trim();
    for (let i = 0; i < 2; i++) { try { text = decodeURIComponent(text); } catch { break; } }
    try { const o = JSON.parse(text); if (o?.ref) return String(o.ref).trim().toUpperCase(); } catch { /* not JSON */ }
    const link = text.match(/\/(?:p|ticket)\/([A-Za-z0-9-]{5,16})(?:[/?#]|$)/);
    if (link) return link[1].toUpperCase();
    const m = text.toUpperCase().match(/\b(?:NB|GL)-[A-Z0-9]{3,12}\b/);
    return m ? m[0] : text.toUpperCase().replace(/\s+/g, '');
};

/*
 * Pass codes made today (api/_lib/passes.js makePassRef): 10 characters, no
 * I, O, 0 or 1. Only the passes API knows these; the older order and guestlist
 * look-up would call them "not found".
 */
export const isNewPassRef = (ref) => /^[A-HJ-NP-Z2-9]{10}$/.test(String(ref || ''));

/*
 * What a failed passes-API answer ({ ok: false, code, status }) means at the gate:
 *   network     the request never got there (or timed out)
 *   signed_out  the server didn't take this phone's sign-in
 *   server      it got there but the server failed (5xx): the pass may be fine
 *   other       a normal refusal: carry on to the older look-up
 */
export const passApiFailure = (res) => {
    if (!res || res.ok) return null;
    if (res.code === 'OFFLINE') return 'network';
    if (res.status === 401 || res.status === 403 || res.code === 'FORBIDDEN' || res.code === 'AUTH') return 'signed_out';
    if (!res.status || res.status >= 500 || res.code === 'UNAVAILABLE' || res.code === 'SERVER') return 'server';
    return 'other';
};

/*
 * After a server error, the second try can find the pass already checked in by
 * the first (the error came after the save). Seconds ago means that was us.
 */
export const RETRY_SELF_MS = 60 * 1000;
export const admittedByRetry = (result, nowMs = Date.now()) => {
    if (result?.reason !== 'already') return false;
    const at = Date.parse(result?.data?.previousAt || '');
    return Number.isFinite(at) && nowMs - at >= -5000 && nowMs - at < RETRY_SELF_MS;
};

/*
 * The camera reads the same QR many times a second, and the pass is often still
 * in view after its result clears. A pass this phone just let in (or found
 * already in) is ignored a little longer, so the screen doesn't flip to an
 * amber "Already checked in" for the person walking through. Kept short: a
 * screenshot of the same pass handed back over the fence must still show amber.
 */
export const repeatWindowMs = (lastReason) => (['admitted', 'already'].includes(lastReason) ? 8000 : 4000);

/* "First scanned 12 seconds ago" when it was moments ago, else the time. */
export const sinceLabel = (iso, nowMs = Date.now()) => {
    const at = Date.parse(iso || '');
    if (!Number.isFinite(at)) return '';
    const secs = Math.max(0, Math.round((nowMs - at) / 1000));
    if (secs < 60) return `${secs} ${secs === 1 ? 'second' : 'seconds'} ago`;
    if (secs < 3600) { const m = Math.round(secs / 60); return `${m} ${m === 1 ? 'minute' : 'minutes'} ago`; }
    return '';
};

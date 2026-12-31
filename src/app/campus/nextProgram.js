/*
 * The programme someone wanted when they still had to verify (its public page, ApplyPage.jsx),
 * kept on this device: an email code brings them straight back to it, and while a person checks
 * their ID it waits on the Campus page. { id, title, closes }
 */
const KEY = 'nb-campus-next';
const store = () => { try { return window.localStorage; } catch { return null; } };

export const saveNext = ({ id, title, closes }) => { try { store()?.setItem(KEY, JSON.stringify({ id, title, closes })); } catch { /* full or blocked */ } };
export const clearNext = () => { try { store()?.removeItem(KEY); } catch { /* blocked */ } };
export const readNext = (today) => {
    try {
        const n = JSON.parse(store()?.getItem(KEY) || 'null');
        if (n && /^[\w-]{1,80}$/.test(n.id) && n.closes >= today) return n;
    } catch { /* not ours */ }
    clearNext();
    return null;
};

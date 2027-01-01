/*
 * The programme or task someone wanted when they still had to verify (ApplyPage.jsx, LockedTask.jsx,
 * CampusMoves.jsx), kept on this device: an email code brings them straight back to it, and while a
 * person checks their ID it waits on the Campus page. { kind: 'program' | 'task', id, title, closes }
 * Only the last one wanted is kept.
 */
const KEY = 'nb-campus-next';
const store = () => { try { return window.localStorage; } catch { return null; } };
const stored = () => { try { return JSON.parse(store()?.getItem(KEY) || 'null'); } catch { return null; } };

export const saveNext = ({ kind = 'program', id, title, closes }) => { try { store()?.setItem(KEY, JSON.stringify({ kind, id, title, closes })); } catch { /* full or blocked */ } };
export const saveNextTask = ({ id, title, ends }) => saveNext({ kind: 'task', id, title, closes: ends });
/* With an id, forgets it only if it's that one. */
export const clearNext = (id) => { try { if (!id || stored()?.id === id) store()?.removeItem(KEY); } catch { /* blocked */ } };
export const readNext = (today) => {
    const n = stored();
    if (n && /^[\w-]{1,80}$/.test(n.id) && n.closes >= today) return { ...n, kind: n.kind === 'task' ? 'task' : 'program' };
    clearNext();
    return null;
};
/* Where verifying leads: back to it (a programme with its questions open), or Campus. */
export const nextPath = (n) => (!n ? '/campus' : n.kind === 'task' ? `/campus?task=${n.id}` : `/campus/apply/${n.id}?apply=1`);

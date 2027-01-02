import { create } from 'zustand';

/*
 * The Ask Newbi chat. It is kept while the app is open (closing the sheet or opening a
 * show from it doesn't lose the thread), and the last few turns are kept on this device
 * so it picks up where they left off next time. It is never saved to their account or
 * sent anywhere. "Start a new chat" clears it; so does a week of not using it.
 *
 *   used: it has been opened, so its code is loaded and it stays in the page
 *   turns: [{ id, q, answer }]   answer is null while it's being worked out (./localAnswer for its shape)
 *   booking: the id of our event being booked from the chat, if one is
 *   restored: the account (or 'guest') whose saved thread has been read this visit
 */
const useAskStore = create(() => ({ open: false, used: false, turns: [], uid: null, restored: undefined, booking: null }));
const { setState: set, getState: get } = useAskStore;

let n = 0;
const KEEP_TURNS = 8;
const KEEP_MS = 7 * 24 * 3600 * 1000;
const keyFor = (uid) => `nb-ask-thread:${uid || 'guest'}`;

export const useAsk = useAskStore;
export const openAsk = () => set({ open: true, used: true });
export const closeAsk = () => set({ open: false });
/* Checkout for one of our own events, opened over the chat (./AskBooking). */
export const startBooking = (eventId) => set({ booking: eventId });
export const closeBooking = () => set({ booking: null });
/* `local`: answered by the app alone and never kept (the tour's example, guide/askDemo.js). */
export const addTurn = (q, { local = false } = {}) => {
    const id = `t${++n}`;
    set(s => ({ turns: [...s.turns, { id, q, answer: null, ...(local ? { local } : {}) }].slice(-20) }));
    return id;
};
export const setAnswer = (id, answer) => set(s => ({ turns: s.turns.map(x => (x.id === id ? { ...x, answer } : x)) }));
/* "Not quite" on an answer the app gave by itself: the same question is answered again in its place, by the AI this time. */
export const redoTurn = (id) => set(s => ({ turns: s.turns.map(x => (x.id === id ? { id: `t${++n}`, q: x.q, answer: null, ai: true } : x)) }));
/* Takes the tour's example away, and nothing else. */
export const dropLocal = () => set(s => ({ turns: s.turns.filter(x => !x.local) }));
/* A chat from last time is waiting to be brought back. */
export const hasThread = () => { try { return Boolean(localStorage.getItem(keyFor(get().uid))); } catch { return false; } };
export const clearAsk = () => {
    try { localStorage.removeItem(keyFor(get().uid)); } catch { /* private mode */ }
    set({ turns: [] });
};
/* Someone else's chat is never shown: a new account starts with an empty one, then reads its own. */
export const forAccount = (uid) => { if (get().uid !== (uid || null)) set({ uid: uid || null, turns: [], restored: undefined }); };

/* A turn as it is kept: the words, and each card as its key. The facts are read again from the app when it comes back. */
export const packTurns = (turns = []) => turns.filter(x => x.answer).slice(-KEEP_TURNS).map(({ q, answer }) => {
    const { cards = [], ask, ...rest } = answer;
    return {
        q,
        answer: {
            ...rest,
            cards: cards.map(c => ({ key: c.thing.key, why: c.why || '', me: c.me || null })),
            ask: ask ? { ...ask, range: ask.range ? ask.range.map(d => new Date(d).toISOString()) : null } : null,
        },
    };
});

/*
 * Kept turns back as ones that can be drawn, from what the app lists now. A show that is
 * over or gone drops out; an answer left without the cards its layout needs becomes plain
 * picks, and one with none at all is left out.
 */
export const unpackTurns = (kept = [], things = []) => {
    const byKey = new Map(things.map(x => [x.key, x]));
    return kept.map(({ q, answer }) => {
        if (!q || !answer) return null;
        const cards = (answer.cards || []).map(c => (byKey.has(c.key) ? { thing: byKey.get(c.key), why: c.why || '', me: c.me || null } : null)).filter(Boolean);
        const needs = { picks: 1, detail: 1, compare: 2, plan: 2 }[answer.layout] || 0;
        if (needs && !cards.length) return null;
        const layout = needs && cards.length < needs ? 'picks' : answer.layout;
        const ask = answer.ask ? { ...answer.ask, range: answer.ask.range ? answer.ask.range.map(d => new Date(d)) : null } : null;
        return { q, answer: { ...answer, layout, cards, ask } };
    }).filter(Boolean);
};

/* After every answer: the thread as it stands, for next time. */
export const saveThread = () => {
    const { uid, turns } = get();
    try {
        if (!turns.some(x => x.answer) || turns.some(x => x.local)) return;
        localStorage.setItem(keyFor(uid), JSON.stringify({ at: Date.now(), turns: packTurns(turns) }));
    } catch { /* private mode, or full */ }
};

/* Once per visit, when the app's lists are in: the thread from last time, if it is recent and the chat is still empty. */
export const restoreThread = (things, now = Date.now()) => {
    const { uid, turns, restored } = get();
    const who = uid || 'guest';
    if (restored === who) return;
    set({ restored: who });
    if (turns.length) return;
    try {
        const saved = JSON.parse(localStorage.getItem(keyFor(uid)) || 'null');
        if (!saved || now - Number(saved.at) > KEEP_MS) { localStorage.removeItem(keyFor(uid)); return; }
        const back = unpackTurns(saved.turns, things).map(x => ({ ...x, id: `t${++n}` }));
        if (back.length) set({ turns: back });
    } catch { /* unreadable: start fresh */ }
};

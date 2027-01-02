import { create } from 'zustand';

/*
 * The Ask Newbi chat, kept while the app is open: closing the sheet or opening a show
 * from it doesn't lose the thread. Nothing is saved anywhere else: it is gone on reload,
 * and it is cleared when the account changes.
 *
 *   used: it has been opened, so its code is loaded and it stays in the page
 *   turns: [{ id, q, answer }]   answer is null while it's being worked out (./localAnswer for its shape)
 */
const useAskStore = create(() => ({ open: false, used: false, turns: [], uid: null }));
const { setState: set, getState: get } = useAskStore;

let n = 0;

export const useAsk = useAskStore;
export const openAsk = () => set({ open: true, used: true });
export const closeAsk = () => set({ open: false });
export const addTurn = (q) => {
    const id = `t${++n}`;
    set(s => ({ turns: [...s.turns, { id, q, answer: null }].slice(-20) }));
    return id;
};
export const setAnswer = (id, answer) => set(s => ({ turns: s.turns.map(x => (x.id === id ? { ...x, answer } : x)) }));
export const clearAsk = () => set({ turns: [] });
/* Someone else's chat is never shown: a new account starts with an empty one. */
export const forAccount = (uid) => { if (get().uid !== (uid || null)) set({ uid: uid || null, turns: [] }); };

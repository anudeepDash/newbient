import { addTurn, dropLocal, hasThread, useAsk } from '../ask/askStore';

/*
 * What the tour shows inside Ask Newbi: a real question with a real answer, made by the app
 * itself (`local`), so it uses up no AI answer and nothing leaves the phone. Never over a
 * chat the person already has. Returns how to take it away again.
 */
export const askDemo = () => {
    if (useAsk.getState().turns.length || hasThread()) return null;
    addTurn('What’s on near me?', { local: true });
    return dropLocal;
};

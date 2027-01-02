/*
 * The client dashboard's live tour (newbi.live/client): it walks the menu, pressing each
 * place open and lighting the page. Labels are the dashboard's own. A place that isn't
 * switched on for a client is passed over.
 */

const MENU = 'nav[aria-label="Dashboard"]';
const place = (text) => ({ text, starts: true, within: MENU });

export const CLIENT_TOURS = {
    client: {
        id: 'client', title: 'Your dashboard',
        steps: [
            { target: MENU, title: 'Five places, one *menu.*', body: 'Home, Results, Work, Billing and Chat. You see only the parts we’re doing for you, and a red dot means something there needs you.' },
            { target: place('Home'), click: true, go: 'Open Home', title: 'Home is what needs *you.*', body: 'What’s waiting on you today. Tap it.' },
            { target: 'main', title: 'For you to do comes *first.*', body: 'A bill, a contract, creatives or creator posts waiting on you are listed at the top. Under it: what we’re working on, and your contact at Newbi, one tap away.' },
            { target: place('Results'), optional: true, click: true, go: 'Open Results', title: 'Results are *live.*', body: 'Ticket sales and ads. Tap it.' },
            { target: 'main', title: 'Numbers you can *read.*', body: 'Ticket sales show sold, collected and checked in, never buyers’ names. An ads report opens with one plain sentence, and Keep a copy saves it as a PDF.' },
            { target: place('Work'), optional: true, click: true, go: 'Open Work', title: 'Work is what we *made.*', body: 'Creatives, creators and files. Tap it.' },
            { target: 'main', title: 'Look, then *Approve.*', body: 'Open a creative with Look and approve, or write what to change and tap Ask for changes. Creator posts work the same way. Download all approved takes the lot.' },
            { target: place('Billing'), optional: true, click: true, go: 'Open Billing', title: 'Bills and documents, on one *page.*', body: 'To pay, to sign, and done. Tap it.' },
            { target: 'main', title: 'Sign and pay in the *browser.*', body: 'To pay, To sign or answer, and Done. Pay now takes UPI, card, netbanking or wallet. A contract is signed by typing your name and drawing or typing a signature.' },
            { target: place('Chat'), click: true, go: 'Open Chat', title: 'Ask us *anything.*', body: 'Chat is how you reach the team. Tap it.' },
            { target: 'main', title: 'We reply here and by *email.*', body: 'Write a message and the team answers. People’s personal details, like ticket buyers’ numbers and creators’ pay, are kept out of your dashboard.' },
        ],
    },
};

import { format } from 'date-fns';

/* The few colours and helpers Ask Newbi's cards share (./AskParts, ./AskAnswers). */

export const SUB = 'text-zinc-600 dark:text-zinc-400';
export const GREEN = 'text-emerald-700 dark:text-neon-green';
export const CARD = 'bg-[#f1f2ee] dark:bg-[#14161c]';
export const FILL = 'bg-black/[0.05] dark:bg-white/[0.07]';
export const LINE = 'border-black/10 dark:border-white/10';
export const DASH = 'border-black/20 dark:border-white/20';
export const HEAD = 'font-heading font-extrabold tracking-[-0.025em]';

export const rupees = (n) => `₹${Number(n).toLocaleString('en-IN')}`;


/* The line under a title: when and where, in plain words. */
export const lineOf = (t, thing, { short = false } = {}) => {
    const day = (d) => format(d, 'EEE d MMM');
    if (thing.kind === 'campaign') return [thing.brand, thing.closes ? t('apply by {date}', { date: day(thing.closes) }) : null, thing.tasks ? (thing.tasks === 1 ? t('1 task') : t('{n} tasks', { n: thing.tasks })) : null].filter(Boolean).join(' · ');
    if (thing.kind === 'task') return [thing.gets, thing.closes ? t('ends {date}', { date: day(thing.closes) }) : null].filter(Boolean).join(' · ');
    if (thing.kind === 'program') return [thing.gets, thing.closes ? t('apply by {date}', { date: day(thing.closes) }) : null].filter(Boolean).join(' · ');
    const price = thing.free ? t('Free') : thing.price ? rupees(thing.price) : null;
    const place = [thing.venue, short ? null : (thing.heldIn || thing.city)].filter(Boolean).filter((x, i, all) => all.indexOf(x) === i).join(', ');
    return (short ? [price, thing.venue || thing.heldIn || thing.city] : [thing.timeLabel, place]).filter(Boolean).join(' · ');
};


/* Opens the thing's own page: over the chat when it is a sheet, in place of it when it is a page. */
export const linkOf = (thing) => ({ to: thing.to || thing.card?.to || '#', state: thing.linkState || thing.card?.linkState });


/* Which of the two a thing can have: { listing, squad: { kind, id } } or null. */
export const goingFor = (thing) => {
    const key = String(thing?.key || '');
    if (thing?.onSale === false && !key.startsWith('listing:')) return null;
    if (key.startsWith('listing:')) return { listing: key.slice(8), squad: { kind: 'show', id: key.slice(8) } };
    if (key.startsWith('show:')) return { listing: null, squad: { kind: 'event', id: key.slice(5) } };
    return null;
};

/* One of our own events or trips with tickets on sale: it can be booked without leaving the chat. */
export const bookable = (thing) => Boolean(thing?.ours) && String(thing?.key || '').startsWith('show:') && thing.onSale === true && !thing.held;

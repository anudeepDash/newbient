import { firstName, formatMoney, isPresent } from '../layout.js';

/** The grey line above the headline. */
export const hi = (name) => `Hi ${firstName(name)}.`;

/** The top of the bright block: the event's or campaign's own picture, else a sticker. */
export const top = (image, alt, art) => (image ? { image, alt: alt || '', art } : { art });

/** ₹ in front of an amount staff typed or the sheet gave, if there is one. */
export const rupees = (amount) => (!isPresent(amount) ? '' : Number.isFinite(Number(amount)) ? formatMoney(amount) : `₹${amount}`);

/** What was bought, a row each, with the total last. */
export const bought = (items, total, totalLabel = 'Total') => {
    const list = (Array.isArray(items) ? items : []).filter(i => i && isPresent(i.name));
    const priced = list.some(i => Number(i.price) > 0);
    return {
        wrap: true,
        rows: list.map(i => {
            const count = Number(i.count) || 1;
            return [`${i.name}${priced && count > 1 ? ` × ${count}` : ''}`, priced ? (Number(i.price) > 0 ? formatMoney(Number(i.price) * count) : 'Free') : `× ${count}`];
        }),
        total: priced && isPresent(total) ? [totalLabel, formatMoney(total)] : null,
    };
};

import { firstName, formatDate, formatMoney, isPresent } from '../layout.js';

/** The grey line above the headline. */
export const hi = (name) => `Hi ${firstName(name)}.`;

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

/** A campaign's picture, brand logo and name, at the top of a creator email. */
export const campaignTop = (data, { brand = data.brand, line = '', title = data.campaignTitle, url = data.campaignUrl } = {}) => ({
    campaign: { image: data.image, logo: data.brandLogo, url, brand, title, line },
});

/** "16 Jan at NICE Grounds" from a campaign's event. */
export const eventLine = (ev) => [ev?.date ? formatDate(ev.date).replace(/,\s*\d{4}$/, '') : '', ev?.venue].filter(Boolean).join(', ');

/** Campaigns open now: the first with its picture large, the rest small. Nothing when none are. */
export const openNow = (campaigns, title = 'Open near you now') => {
    const list = (Array.isArray(campaigns) ? campaigns : []).filter(c => c && isPresent(c.title));
    return list.length ? [{ heading: title }, ...list.map((c, i) => ({ story: { ...c, label: 'See the campaign', compact: i > 0, last: i > 0 && i === list.length - 1 } }))] : [];
};

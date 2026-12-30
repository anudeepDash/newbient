/*
 * Reads the ticket pages of a list of shows on this computer, and adds what each
 * page says to its entry, ready to paste into Listed shows → Add with Claude.
 * Some ticket sites (District, BookMyShow) turn our server away but open normally
 * at home, so their details have to travel with the list. A site that refuses
 * here too is left as it is.
 *
 *   node scripts/read-show-pages.mjs list.json [out.json]
 */
import fs from 'node:fs';
import { fetchPage, readShowHtml } from '../api/_lib/showPage.js';

const [from, to = from] = process.argv.slice(2);
if (!from) { console.error('Usage: node scripts/read-show-pages.mjs list.json [out.json]'); process.exit(1); }
const list = JSON.parse(fs.readFileSync(from, 'utf8'));
const readOn = new Date(Date.now() + 330 * 60000).toISOString().slice(0, 10);
const count = { read: 0, missing: 0, refused: 0 };

const readOne = async (entry) => {
    const page = await fetchPage(entry.ticketUrl).catch(() => ({ status: 0, html: '' }));
    if (page.status === 404 || page.status === 410) { count.missing += 1; return { ...entry, page: { readOn, missing: true } }; }
    const { found, show, sessions, more, banner } = page.html ? readShowHtml(page.html, entry.ticketUrl) : {};
    if (!found) { count.refused += 1; return entry; }
    count.read += 1;
    return { ...entry, page: { readOn, show, sessions, more, banner } };
};

const out = [];
// A few at a time, to go easy on their sites.
for (let i = 0; i < list.length; i += 4) out.push(...await Promise.all(list.slice(i, i + 4).map(readOne)));
fs.writeFileSync(to, JSON.stringify(out));
console.log(`${out.length} shows: ${count.read} read, ${count.refused} could not be read, ${count.missing} with a page that is gone. Saved to ${to}`);

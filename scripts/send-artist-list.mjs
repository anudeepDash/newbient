/*
 * Sends a list of artists to Newbi's Artists page (api/_lib/artistDirectory.js), so
 * nobody has to paste it in the admin. It only adds: a photo, description or link the
 * team already saved stays, and an artist taken off the page stays off.
 *
 * Uses the same key as the weekly show list. Connect this computer once with:
 *   node scripts/send-show-list.mjs --connect
 * then:
 *   node scripts/send-artist-list.mjs list.json
 *
 * list.json: [{ "name", "size": "big" | "medium", "type", "bio", "spotify", "instagram" }]
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const KEY_FILE = path.join(os.homedir(), '.newbi-show-list-key');
const TO = `${process.env.NEWBI_LIST_TO || 'https://app.newbi.live'}/api/forms?type=shows&action=auto-import`;
const GROUP = 50;
const stop = (why) => { console.error(why); process.exit(1); };

const [what] = process.argv.slice(2);
if (!what) stop('Usage: node scripts/send-artist-list.mjs list.json');
if (!fs.existsSync(KEY_FILE)) stop('This computer isn’t connected yet. In Listed shows → Automatic, press “Make a key”, copy it, then run: node scripts/send-show-list.mjs --connect');
const key = fs.readFileSync(KEY_FILE, 'utf8').trim();

let data;
try { data = JSON.parse(fs.readFileSync(what, 'utf8')); } catch (e) { stop(`That file couldn’t be read as a list: ${e.message}`); }
const artists = (Array.isArray(data) ? data : data?.artists || []).filter(a => a && String(a.name || '').trim());
if (!artists.length) stop('There are no artists in that file to send.');

const out = { added: [], updated: [], same: [], skipped: [] };
let shows = 0;
let problem = '';
for (let i = 0; i < artists.length && !problem; i += GROUP) {
    try {
        const res = await fetch(TO, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'User-Agent': 'NewbiShowList/1.0', 'x-newbi-list-key': key },
            body: JSON.stringify({ artists: artists.slice(i, i + GROUP) }),
            signal: AbortSignal.timeout(90_000),
        });
        const body = await res.json().catch(() => null);
        if (body?.success && Array.isArray(body.added)) { Object.keys(out).forEach(k => out[k].push(...(body[k] || []))); shows += body.shows || 0; }
        else if (body?.success) problem = 'Newbi took the list as shows, not artists: the site doesn’t have the Artists page yet.';
        else if (res.headers.get('x-vercel-mitigated')) problem = 'Newbi’s firewall turned this away. It needs the rule that lets the show list through.';
        else problem = body?.error || `Newbi answered with ${res.status}.`;
    } catch (e) { problem = `Newbi couldn’t be reached: ${e.message}`; }
}

console.log(`${out.added.length} added, ${out.updated.length} filled in, ${out.same.length} already there, ${out.skipped.length} left out. ${shows} listed ${shows === 1 ? 'show' : 'shows'} filled in.`);
out.skipped.forEach(s => console.log(`  left out: ${s.name} (${s.why})`));
if (problem) stop(`Stopped early: ${problem} Run it again to send the rest; nothing is added twice.`);

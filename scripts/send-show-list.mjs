/*
 * Sends a list of shows to Newbi, so nobody has to paste it in the admin. Shows
 * that match their ticket page go live by themselves if that's switched on in
 * Listed shows → Automatic; the rest wait there in "To check".
 * Run read-show-pages.mjs on the list first.
 *
 *   node scripts/send-show-list.mjs --connect    once: saves the key you copied in the admin (from the clipboard, on a Mac)
 *   node scripts/send-show-list.mjs list.json
 */
import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { readShowList } from '../src/lib/showList.js';

const KEY_FILE = path.join(os.homedir(), '.newbi-show-list-key');
const TO = `${process.env.NEWBI_LIST_TO || 'https://app.newbi.live'}/api/forms?type=shows&action=auto-import`;
const GROUP = 5;
const stop = (why) => { console.error(why); process.exit(1); };

const [what] = process.argv.slice(2);
if (!what) stop('Usage: node scripts/send-show-list.mjs list.json');
if (what === '--connect') {
    const copied = () => execFileSync('pbpaste', { encoding: 'utf8' }).trim();
    const isKey = (v) => /^nbl_[\w-]{43}$/.test(v);
    let key = copied();
    // Copying this command replaces a key copied before it, so wait for the key instead of giving up.
    if (!isKey(key)) console.log('Waiting for the key. In Listed shows → Automatic, press “Make a key”, then its copy button.');
    for (let i = 0; i < 590 && !isKey(key); i += 1) { await new Promise(r => setTimeout(r, 1000)); key = copied(); }
    if (!isKey(key)) stop('No key was copied in 10 minutes. Run this again when you’re ready.');
    fs.writeFileSync(KEY_FILE, key, { mode: 0o600 });
    fs.chmodSync(KEY_FILE, 0o600);
    console.log('Connected. This computer can now send lists of shows to Newbi.');
    process.exit(0);
}

if (!fs.existsSync(KEY_FILE)) stop('This computer isn’t connected yet. In Listed shows → Automatic, press “Make a key”, copy it, then run: node scripts/send-show-list.mjs --connect');
const key = fs.readFileSync(KEY_FILE, 'utf8').trim();
const today = new Date(Date.now() + 330 * 60000).toISOString().slice(0, 10);
const { shows, skipped } = readShowList(fs.readFileSync(what, 'utf8'), today);
if (!shows.length) stop('There are no shows in that file to send.');

const out = { live: [], waiting: [], updated: [], skipped: [...skipped] };
const run = randomUUID();
let problem = '';
for (let i = 0; i < shows.length && !problem; i += GROUP) {
    try {
        const res = await fetch(TO, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'User-Agent': 'NewbiShowList/1.0', 'x-newbi-list-key': key },
            body: JSON.stringify({ run, shows: shows.slice(i, i + GROUP) }),
            signal: AbortSignal.timeout(90_000),
        });
        const data = await res.json().catch(() => null);
        if (data?.success) Object.keys(out).forEach(k => out[k].push(...(data[k] || [])));
        else if (res.headers.get('x-vercel-mitigated')) problem = 'Newbi’s firewall turned this away. It needs a rule that lets the show list through.';
        else problem = data?.error || `Newbi answered with ${res.status}.`;
    } catch (e) { problem = `Newbi couldn’t be reached: ${e.message}`; }
}

const list = (title, items) => items.length && console.log(`\n${title} (${items.length})\n${items.map(x => `- ${x.title ? `${x.title}: ${x.why}` : x}`).join('\n')}`);
list('Live now', out.live);
list('Waiting in “To check”', out.waiting);
list('Already listed, details updated', out.updated);
list('Left out', out.skipped);
if (problem) stop(`\nStopped early: ${problem} Sending the same file again is safe: shows already added are skipped.`);

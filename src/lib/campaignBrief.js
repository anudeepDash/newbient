/*
 * A campaign's brief files and the scripts creators pick from. Shared by the
 * admin editor, the creator's campaign page, the brief viewer (/c/:id/brief)
 * and the server (api/_lib/creatorApp.js, campaign-script), so it stays free
 * of browser-only code. Reading a PDF's text is in briefPdfText.js.
 *
 *   campaign.briefFiles  [{ url, name, kind, size }]   up to 10, opened in the app
 *   campaign.scripts     [{ no, title, text }]          numbered as in the brief
 *   campaign.scriptPick  true → shortlisted creators pick one script
 *   campaigns/{id}/submissions/{uid}.script  { no, title, at }  the creator's pick
 *
 * Each deliverable (campaign.tasks[]) can carry the same three fields: its own
 * brief files and scripts. A pick for a deliverable is saved at
 *   campaigns/{id}/submissions/{uid}.taskScripts[taskId]  { no, title, at }
 */

export const MAX_BRIEF_FILES = 10;
export const MAX_SCRIPTS = 40;

const str = (v, max) => String(v ?? '').trim().slice(0, max);

const OFFICE_EXT = ['doc', 'docx', 'ppt', 'pptx', 'xls', 'xlsx'];
const IMAGE_EXT = ['jpg', 'jpeg', 'png', 'webp', 'gif', 'heic', 'heif'];

const extOf = (value) => {
    const clean = String(value || '').split(/[?#]/)[0];
    const m = clean.match(/\.([a-z0-9]{2,5})$/i);
    return m ? m[1].toLowerCase() : '';
};

/** 'pdf' | 'image' | 'office' | 'other', from the stored kind, the name or the link. */
export const briefFileKind = (file = {}) => {
    if (['pdf', 'image', 'office', 'other'].includes(file.kind)) return file.kind;
    const ext = extOf(file.name) || extOf(file.url);
    const type = String(file.type || '').toLowerCase();
    if (ext === 'pdf' || type === 'application/pdf') return 'pdf';
    if (IMAGE_EXT.includes(ext) || type.startsWith('image/')) return 'image';
    if (OFFICE_EXT.includes(ext)) return 'office';
    return 'other';
};

/** What the file picker accepts: PDFs, pictures and Office documents. */
export const BRIEF_FILE_ACCEPT = '.pdf,application/pdf,image/*,.doc,.docx,.ppt,.pptx,.xls,.xlsx';

export const cleanBriefFiles = (files) => (Array.isArray(files) ? files : [])
    .map(f => ({
        url: str(f?.url, 1000),
        name: str(f?.name, 160) || 'Brief',
        kind: briefFileKind(f),
        size: Math.max(0, Math.round(Number(f?.size) || 0)),
    }))
    .filter(f => /^https:\/\//i.test(f.url))
    .slice(0, MAX_BRIEF_FILES);

export const cleanScripts = (scripts) => {
    const seen = new Set();
    return (Array.isArray(scripts) ? scripts : [])
        .map(s => ({
            no: Math.round(Number(s?.no)),
            title: str(s?.title, 160),
            text: str(s?.text, 4000),
        }))
        .filter(s => Number.isFinite(s.no) && s.no >= 1 && s.no <= 999 && (s.title || s.text) && !seen.has(s.no) && seen.add(s.no))
        .sort((a, b) => a.no - b.no)
        .slice(0, MAX_SCRIPTS);
};

/** The scripts creators can pick from (a campaign's or a deliverable's), or [] when picking is off. */
export const pickableScripts = (holder) => (holder?.scriptPick ? cleanScripts(holder.scripts) : []);

/** The deliverable with this id, or null. */
export const taskById = (campaign, taskId) => (campaign?.tasks || []).find(t => String(t?.id) === String(taskId)) || null;

/** A creator's pick from their submissions record: the campaign's (no taskId) or a deliverable's. */
export const scriptPickOf = (record, taskId) => (taskId ? record?.taskScripts?.[String(taskId)] : record?.script) || null;

export const scriptLabel = (s) => (s ? `Script ${s.no}${s.title ? ` · ${s.title}` : ''}` : '');

/** The in-app viewer for a campaign's brief files, or a deliverable's with taskId (index 0 is the first). */
export const briefViewPath = (campaignId, index = 0, taskId = null) => {
    const query = [taskId ? `task=${encodeURIComponent(taskId)}` : null, index ? `f=${index + 1}` : null].filter(Boolean).join('&');
    return `/c/${encodeURIComponent(campaignId)}/brief${query ? `?${query}` : ''}`;
};

export const fileSizeLabel = (bytes) => {
    const n = Number(bytes) || 0;
    if (!n) return '';
    if (n < 1024 * 1024) return `${Math.max(1, Math.round(n / 1024))} KB`;
    return `${(n / (1024 * 1024)).toFixed(n < 10 * 1024 * 1024 ? 1 : 0)} MB`;
};

/* ── Finding the scripts in a brief's text ─────────────────────────────── */

const WORD_NUMBERS = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12 };
const KEYWORDS = ['script', 'option', 'concept', 'idea', 'reel', 'video', 'hook', 'variant', 'version'];
const HEADING = new RegExp(
    `^\\s*(?:[#*•\\-–]\\s*)?(${KEYWORDS.join('|')})\\s*(?:#|no\\.?|number)?\\s*[-:.]?\\s*(\\d{1,3}|${Object.keys(WORD_NUMBERS).join('|')})\\b\\s*[-:.)–—|]*\\s*(.*)$`,
    'i',
);

/*
 * The numbered scripts in a brief, from its text (one line per line of the
 * page). A heading is a line that starts "Script 1", "Script #2:", "SCRIPT
 * THREE –", and so on; everything until the next heading is that script.
 * "Script" headings win; without any, "Option 1", "Concept 2", "Reel 3" …
 * count when there are at least two. A number listed twice (a contents
 * page, then the script) keeps the longer one.
 */
export const findScriptsInText = (text) => {
    const lines = String(text || '').split(/\r?\n/).map(l => l.replace(/\s+/g, ' ').trim());
    const headings = [];
    lines.forEach((line, i) => {
        const m = line.match(HEADING);
        if (!m) return;
        const raw = m[2].toLowerCase();
        const no = WORD_NUMBERS[raw] || Number(raw);
        if (!no) return;
        headings.push({ i, keyword: m[1].toLowerCase(), no, rest: m[3].trim() });
    });
    const scriptHeads = headings.filter(h => h.keyword === 'script');
    let chosen = scriptHeads;
    if (!chosen.length) {
        // The most common other keyword, if it numbers at least two things.
        const counts = {};
        headings.forEach(h => { counts[h.keyword] = (counts[h.keyword] || 0) + 1; });
        const best = Object.entries(counts).sort((a, b) => b[1] - a[1])[0];
        chosen = best && best[1] >= 2 ? headings.filter(h => h.keyword === best[0]) : [];
    }
    const byNo = new Map();
    chosen.forEach((h, k) => {
        const end = k + 1 < chosen.length ? chosen[k + 1].i : lines.length;
        const body = lines.slice(h.i + 1, end).filter(Boolean);
        const title = (h.rest || body[0] || '').replace(/^[-:–—|]+\s*/, '').slice(0, 120);
        const bodyText = (h.rest ? body : body.slice(1)).join('\n').trim();
        const text = bodyText || (h.rest ? '' : body.join('\n'));
        const prev = byNo.get(h.no);
        if (!prev || text.length > prev.text.length) byNo.set(h.no, { no: h.no, title, text });
    });
    return cleanScripts([...byNo.values()]);
};

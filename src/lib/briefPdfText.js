import * as pdfjsLib from 'pdfjs-dist';
import pdfWorker from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

/*
 * The text of a PDF (a File or a link), one line per line of the page, for
 * finding the scripts in a campaign brief (lib/campaignBrief.js). Runs in the
 * browser with the same pdf.js the document viewer uses; nothing is sent anywhere.
 */

if (typeof window !== 'undefined' && !pdfjsLib.GlobalWorkerOptions.workerSrc) {
    pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorker;
}

const MAX_PAGES = 60;

export const readPdfText = async (source) => {
    const data = source instanceof Blob ? new Uint8Array(await source.arrayBuffer()) : null;
    const task = pdfjsLib.getDocument(data ? { data } : { url: source });
    const pdf = await task.promise;
    const pages = [];
    try {
        for (let p = 1; p <= Math.min(pdf.numPages, MAX_PAGES); p += 1) {
            const page = await pdf.getPage(p);
            const content = await page.getTextContent();
            // Group the pieces into lines by their height on the page, top to bottom.
            const rows = [];
            content.items.forEach((item) => {
                if (!('str' in item)) return;
                const y = Math.round(item.transform[5]);
                const x = item.transform[4];
                let row = rows.find(r => Math.abs(r.y - y) <= 3);
                if (!row) { row = { y, parts: [] }; rows.push(row); }
                row.parts.push({ x, w: Number(item.width) || 0, s: item.str });
            });
            rows.sort((a, b) => b.y - a.y);
            // Pieces that touch are one word; a gap between them is a space.
            const joinRow = (parts) => parts.sort((a, b) => a.x - b.x).reduce((out, part, i, all) => {
                if (!i) return part.s;
                const prev = all[i - 1];
                return out + (part.x - (prev.x + prev.w) > 1.5 ? ' ' : '') + part.s;
            }, '');
            pages.push(rows.map(r => joinRow(r.parts).replace(/\s+/g, ' ').trim()).filter(Boolean).join('\n'));
        }
    } finally {
        pdf.destroy?.();
    }
    return pages.join('\n');
};

import { describe, it, expect, vi } from 'vitest';
import fs from 'node:fs';
import { readSample } from '../api/_lib/whatsappCenter.js';
import { TEMPLATES } from '../scripts/submit-wa-templates.mjs';

/*
 * WhatsApp → Templates → Submit to Meta needs each template's sample picture (or PDF). The server reads it
 * from its own files: since Bot Protection went on, asking the site for it gets a 429 challenge page.
 */
describe('The sample file for a template sent to Meta', () => {
    const files = [...new Set(TEMPLATES.map(t => t.header?.image || t.header?.document).filter(Boolean))];
    const shipped = JSON.parse(fs.readFileSync('vercel.json', 'utf8')).functions['api/creator-join.js'].includeFiles;

    it('is read from the server’s own files, without asking the site', async () => {
        const fetchImpl = vi.fn();
        expect(files.length).toBeGreaterThan(10);
        for (const file of files) {
            const out = await readSample(file, { fetchImpl });
            expect(out.bytes?.length, file).toBe(fs.statSync(file).size);
        }
        expect(fetchImpl).not.toHaveBeenCalled();
    });

    it('is shipped with the function that submits templates', () => {
        expect(shipped).toBe('public/og/wa-*');
        files.forEach(file => expect(file, file).toMatch(/^public\/og\/wa-[\w.-]+$/));
    });

    it('falls back to the site when a file wasn’t shipped, and says why when that fails too', async () => {
        const ok = vi.fn(async () => ({ ok: true, status: 200, headers: { get: () => 'image/jpeg' }, arrayBuffer: async () => new Uint8Array([1, 2, 3]).buffer }));
        expect((await readSample('public/og/wa-ticket-v1.jpg', { roots: ['/nowhere'], fetchImpl: ok })).bytes).toHaveLength(3);
        expect(ok.mock.calls[0][0]).toMatch(/\/og\/wa-ticket-v1\.jpg$/);
        // What Bot Protection answers our own server: a challenge page.
        const challenged = vi.fn(async () => ({ ok: false, status: 429, headers: { get: () => 'text/html; charset=utf-8' } }));
        expect((await readSample('public/og/wa-ticket-v1.jpg', { roots: ['/nowhere'], fetchImpl: challenged })).error).toMatch(/wa-ticket-v1\.jpg.*answered 429/);
        // A page in place of the picture is not the picture, whatever the status.
        const page = vi.fn(async () => ({ ok: true, status: 200, headers: { get: () => 'text/html' }, arrayBuffer: async () => new ArrayBuffer(9) }));
        expect((await readSample('public/og/wa-ticket-v1.jpg', { roots: ['/nowhere'], fetchImpl: page })).bytes).toBeUndefined();
        const down = vi.fn(async () => { throw new Error('offline'); });
        expect((await readSample('public/og/wa-ticket-v1.jpg', { roots: ['/nowhere'], fetchImpl: down })).error).toMatch(/didn’t answer/);
    });

    it('only ever reads from the cards folder', async () => {
        const fetchImpl = vi.fn();
        expect((await readSample('public/og/../../.env', { fetchImpl })).error).toMatch(/isn’t one of ours/);
        expect((await readSample('public/index.html', { fetchImpl })).error).toMatch(/isn’t one of ours/);
        expect(fetchImpl).not.toHaveBeenCalled();
    });
});

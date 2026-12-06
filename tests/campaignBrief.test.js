import { describe, it, expect } from 'vitest';
import { findScriptsInText, cleanScripts, cleanBriefFiles, briefFileKind, pickableScripts, briefViewPath } from '../src/lib/campaignBrief.js';

describe('findScriptsInText', () => {
    it('reads "Script N" headings and the text under them', () => {
        const text = 'Brief\nScript 1: Morning routine\nOpen on the alarm.\nGrab the can.\nSCRIPT #2 - Gym bag\nPull out the can.\nScript Three – Study night\nSip and focus.';
        expect(findScriptsInText(text)).toEqual([
            { no: 1, title: 'Morning routine', text: 'Open on the alarm.\nGrab the can.' },
            { no: 2, title: 'Gym bag', text: 'Pull out the can.' },
            { no: 3, title: 'Study night', text: 'Sip and focus.' },
        ]);
    });

    it('keeps the longer copy when a contents page lists a script first', () => {
        const text = 'Script 1 – Dance\nScript 2 – Skit\nScript 1 – Dance\nDance to the jingle, then show the pack.\nScript 2 – Skit\nA two-person skit ending on the pack.';
        const scripts = findScriptsInText(text);
        expect(scripts.map(s => s.no)).toEqual([1, 2]);
        expect(scripts[0].text).toBe('Dance to the jingle, then show the pack.');
    });

    it('falls back to "Option N" when there are no script headings, and finds nothing in plain text', () => {
        expect(findScriptsInText('Option 1: Dance\nDo a dance.\nOption 2: Skit\nDo a skit.').map(s => s.title)).toEqual(['Dance', 'Skit']);
        expect(findScriptsInText('Option 1 is the only idea here.')).toEqual([]);
        expect(findScriptsInText('A brief with no scripts.')).toEqual([]);
    });
});

describe('brief model', () => {
    it('cleans scripts: numbers, duplicates, empty ones, order', () => {
        expect(cleanScripts([{ no: '2', title: 'b' }, { no: 2, title: 'dup' }, { no: 1, text: 'a' }, { no: 0, title: 'x' }, { no: 3 }]))
            .toEqual([{ no: 1, title: '', text: 'a' }, { no: 2, title: 'b', text: '' }]);
    });

    it('keeps only https files and knows their kind', () => {
        expect(cleanBriefFiles([{ url: 'http://x/a.pdf' }, { url: 'https://x/a.pdf', name: 'A' }])).toEqual([{ url: 'https://x/a.pdf', name: 'A', kind: 'pdf', size: 0 }]);
        expect(['a.PDF', 'b.docx', 'c.jpg', 'd.zip'].map(name => briefFileKind({ name }))).toEqual(['pdf', 'office', 'image', 'other']);
        expect(briefFileKind({ url: 'https://x/o/deck.pptx?alt=media' })).toBe('office');
    });

    it('offers scripts only when picking is on', () => {
        const scripts = [{ no: 1, title: 'a' }];
        expect(pickableScripts({ scriptPick: false, scripts })).toEqual([]);
        expect(pickableScripts({ scriptPick: true, scripts })).toHaveLength(1);
    });

    it('links to the viewer', () => {
        expect(briefViewPath('abc')).toBe('/c/abc/brief');
        expect(briefViewPath('abc', 1)).toBe('/c/abc/brief?f=2');
    });
});

describe('deliverable briefs', () => {
    it('links to a deliverable’s files and reads its pick', async () => {
        const { briefViewPath: path, scriptPickOf, taskById } = await import('../src/lib/campaignBrief.js');
        expect(path('abc', 0, 't 1')).toBe('/c/abc/brief?task=t%201');
        expect(path('abc', 2, 't1')).toBe('/c/abc/brief?task=t1&f=3');
        const record = { script: { no: 1 }, taskScripts: { t1: { no: 4 } } };
        expect(scriptPickOf(record)).toEqual({ no: 1 });
        expect(scriptPickOf(record, 't1')).toEqual({ no: 4 });
        expect(scriptPickOf(record, 't2')).toBeNull();
        expect(taskById({ tasks: [{ id: 7, title: 'Reel' }] }, '7').title).toBe('Reel');
    });
});

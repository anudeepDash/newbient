import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

/*
 * Icons are imported one by one ('lucide-react/dist/esm/icons/x'). The build groups them into a few
 * files by which parts of the site use them (vite.config.js iconAreas); an import from the all-in-one
 * 'lucide-react' entry re-exports every icon and would quietly put them all in the landing site's file.
 */
const walk = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap(d => (d.isDirectory() ? walk(path.join(dir, d.name)) : /\.(jsx?|tsx?)$/.test(d.name) ? [path.join(dir, d.name)] : []));

describe('icon imports', () => {
    it('imports each icon from its own file, never the all-in-one lucide-react entry', () => {
        const root = path.resolve(__dirname, '..', 'src');
        const bad = walk(root).filter(f => /from\s*['"]lucide-react['"]/.test(fs.readFileSync(f, 'utf8'))).map(f => path.relative(root, f));
        expect(bad).toEqual([]);
    });

    it("uses Newbi's own icons (src/icons), not lucide, everywhere but the landing pages", () => {
        const root = path.resolve(__dirname, '..', 'src');
        const bad = walk(root).map(f => path.relative(root, f)).filter(f => !/^(icons|landing)\//.test(f) && /lucide-react/.test(fs.readFileSync(path.join(root, f), 'utf8')));
        expect(bad).toEqual([]);
    });

    it('has no browser calendars, dropdowns, suggestion lists or pop-ups left', () => {
        const root = path.resolve(__dirname, '..', 'src');
        // components/ui has the site's own: DateInput, GlassSelect, SuggestInput and askConfirm.
        const native = /<input[^>]*type="(?:date|time|datetime-local|month)"|<select[\s>]|<datalist|window\.(?:confirm|alert|prompt)\(/;
        const code = (f) => fs.readFileSync(f, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
        const bad = walk(root).filter(f => f.endsWith('.jsx') && native.test(code(f))).map(f => path.relative(root, f)).filter(f => f !== 'components/ui/askConfirm.jsx');
        expect(bad).toEqual([]);
    });
});

import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

/*
 * The API runs on plain Node, which (unlike the app's bundler) needs the file
 * extension on every relative import. A file under src/ that the API pulls in
 * and that imports './thing' without '.js' takes the whole function down with
 * ERR_MODULE_NOT_FOUND, and the tests don't notice because they run through
 * the bundler. This follows every relative import from the API's files and
 * fails on one without an extension, or one that points at nothing.
 */
const root = path.resolve(__dirname, '..');
const walk = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap(d => (d.isDirectory() ? walk(path.join(dir, d.name)) : d.name.endsWith('.js') ? [path.join(dir, d.name)] : []));
const importsOf = (file) => [...fs.readFileSync(file, 'utf8').matchAll(/(?:^|\n)\s*(?:import|export)\s[^'"]*?from\s*['"](\.{1,2}\/[^'"]+)['"]|import\(\s*['"](\.{1,2}\/[^'"]+)['"]\s*\)/g)].map(m => m[1] || m[2]);

describe('everything the API imports can be loaded by Node', () => {
    it('has a file extension on every relative import, and the file exists', () => {
        const seen = new Set();
        const queue = walk(path.join(root, 'api'));
        const bad = [];
        while (queue.length) {
            const file = queue.pop();
            if (seen.has(file)) continue;
            seen.add(file);
            for (const spec of importsOf(file)) {
                const target = path.resolve(path.dirname(file), spec);
                const where = `${path.relative(root, file)} → ${spec}`;
                if (!/\.(js|mjs|cjs|json)$/.test(spec)) { bad.push(`${where} (no extension)`); continue; }
                if (!fs.existsSync(target)) { bad.push(`${where} (missing file)`); continue; }
                if (/\.m?js$/.test(target)) queue.push(target);
            }
        }
        expect(bad).toEqual([]);
        expect(seen.size).toBeGreaterThan(40);
    });
});

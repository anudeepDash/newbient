import { describe, it, expect, afterEach, vi } from 'vitest';
import { resolveSender, SENDERS } from '../api/_lib/mail/accounts.js';

describe('mail senders', () => {
    afterEach(() => vi.unstubAllEnvs());

    it('general mail ignores a leftover SMTP_FROM', () => {
        vi.stubEnv('SMTP_FROM', 'Weekly by Concert Zone. <weekly@newbi.live>');
        vi.stubEnv('SMTP_FROM_OFFICIAL', '');
        expect(resolveSender('official').from).toBe('"newbi.live" <partnership@newbi.live>');
    });

    it('SMTP_FROM_OFFICIAL can still change the general sender', () => {
        vi.stubEnv('SMTP_FROM_OFFICIAL', 'Newbi <noreply@newbi.live>');
        expect(resolveSender('official').from).toBe('"Newbi" <noreply@newbi.live>');
    });

    it('no sender carries the Concert Zone name', () => {
        Object.values(SENDERS).forEach(s => expect(s.name).not.toMatch(/concert ?zone/i));
    });
});

describe('poster emails', () => {
    it('escape what people typed, use art that exists, and carry their text version', async () => {
        const { render } = await import('../api/_lib/mail/templates/index.js');
        const { existsSync } = await import('node:fs');
        const origin = 'https://www.newbi.live';
        const all = [
            render('client-dashboard', { kind: 'message', client: '<b>Co</b>', name: 'Priya', text: '<script>x</script>' }, { origin }),
            render('client-dashboard', { kind: 'approval', client: 'Co', items: ['A', 'B'], creatives: [{ title: 'A', image: 'javascript:alert(1)' }, { title: 'B' }] }, { origin }),
            render('client-dashboard', { kind: 'invoice', client: 'Co', items: ['N1'], invoices: [{ number: 'N1', due: '₹5', total: '₹5' }] }, { origin }),
            render('client-dashboard', { kind: 'report', client: 'Co', report: { main: { value: '4', label: 'clicks' }, days: [1, 2, 1] } }, { origin }),
            render('campaign-review-access', { campaignTitle: 'Launch' }, { origin }),
            render('campus-code', { code: '482913', college: 'X' }, { origin }),
        ];
        all.forEach(({ html }) => {
            expect(html).not.toMatch(/<script>|<b>Co|javascript:|undefined|NaN/);
            [...html.matchAll(/https:\/\/www\.newbi\.live(\/brand\/[^"]+\.png)/g)].forEach(m => expect(existsSync(`public${m[1]}`), m[1]).toBe(true));
        });
        expect(all[2].text).toContain('₹5');
        expect(all[5].text).toContain('482913');
    });
});

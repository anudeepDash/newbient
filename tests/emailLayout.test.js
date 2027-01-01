import { describe, it, expect } from 'vitest';
import { excerpt, sanitizeHtml } from '../api/_lib/mail/layout.js';
import { render } from '../api/_lib/mail/templates/index.js';

const brief = '<p dir="ltr" style="caret-color: rgb(0, 0, 0); color: rgb(0, 0, 0); font-size: medium;">Promote&nbsp;<em>The Tour</em> in Bengaluru.</p><p>Post <strong>2 reels</strong>.</p>';

describe('email layout', () => {
    it('shows an editor brief as text, not markup', () => {
        const { html, text } = render('campaign-invite', { campaignTitle: 'Tour', description: brief }, { origin: 'https://www.newbi.live' });
        expect(html).not.toContain('&lt;p');
        expect(html).toContain('Promote The Tour in Bengaluru.');
        expect(text).toContain('Promote The Tour in Bengaluru.\n\nPost 2 reels.');
    });

    it('cuts long briefs at a word', () => {
        const out = excerpt('word '.repeat(200), 50);
        expect(out.length).toBeLessThanOrEqual(51);
        expect(out.endsWith('word…')).toBe(true);
    });

    it('drops pasted colours from staff html', () => {
        expect(sanitizeHtml('<p style="color: rgb(0,0,0); text-align:center">Hi</p>')).toBe('<p style="text-align:center">Hi</p>');
    });

    it('has social links, unsubscribe only on marketing mail, and a copyright line', () => {
        const marketing = render('campaign-invite', {}, { origin: 'https://www.newbi.live' }).html;
        const transactional = render('welcome', {}, { origin: 'https://www.newbi.live' }).html;
        expect(marketing).toContain('https://www.newbi.live/unsubscribe');
        expect(transactional).not.toContain('/unsubscribe');
        for (const html of [marketing, transactional]) {
            expect(html).toContain('instagram.com/newbi.live');
            expect(html).toContain('linkedin.com/company/newbi-ent');
            // Emails are signed newbi.live, linked to the site (layout footer).
            expect(html).toMatch(/© \d{4} (<a [^>]*>)?newbi\.live(<\/a>)?\. All rights reserved\./);
        }
    });
});

describe('every email', () => {
    const origin = 'https://www.newbi.live';

    it('renders with nothing filled in, on the one design, with art that exists', async () => {
        const { TEMPLATES } = await import('../api/_lib/mail/templates/index.js');
        const { existsSync } = await import('node:fs');
        for (const name of Object.keys(TEMPLATES)) {
            const { html, text, subject } = render(name, {}, { origin });
            expect(subject, name).toBeTruthy();
            if (name !== 'campus-code') expect(html + text + subject, name).not.toMatch(/undefined|NaN|\[object/);
            expect(html, name).toContain(name.startsWith('trip-') ? 'ghumi-logo-email' : 'newbi-logo-email');
            [...html.matchAll(/https:\/\/www\.newbi\.live(\/brand\/[^"]+\.png)/g)].forEach(m => expect(existsSync(`public${m[1]}`), `${name} ${m[1]}`).toBe(true));
        }
    });

    it('puts the QR code and its text code in the pass', () => {
        const { html, text } = render('pass-confirmed', { name: 'Riya', eventName: '<b>Gig</b>', ref: 'NB-1' }, { origin });
        expect(html).toContain('/api/qr?text=NB-1');
        expect(html).not.toContain('<b>Gig');
        expect(text).toContain('Pass code: NB-1');
        expect(render('pass-confirmed', { mode: 'rsvp', ref: 'NB-1' }, { origin }).html).not.toContain('/api/qr');
    });

    it('adds up what was bought', () => {
        const { text } = render('pass-confirmed', { mode: 'confirmation', items: [{ name: 'Gold', count: 2, price: 1999 }, { name: 'Child', count: 1, price: 0 }], totalAmount: 3998 }, { origin });
        expect(text).toContain('Gold × 2: ₹3,998');
        expect(text).toContain('Child: Free');
        expect(text).toContain('Total paid: ₹3,998');
    });
});

describe('creator group invite', () => {
    const base = { name: '{{first_name}}', city: 'Bengaluru', groupUrl: 'https://chat.whatsapp.com/abc' };

    it('uses the shared layout with the join button and keeps the merge tag', () => {
        const out = render('creator-group-invite', base, { origin: 'https://newbi.live' });
        expect(out.subject).toBe('Your invite to the Newbi Bengaluru creator group');
        expect(out.sender).toBe('creators');
        expect(out.kind).toBe('marketing');
        expect(out.html).toContain('https://chat.whatsapp.com/abc');
        expect(out.html).toContain('Join the Bengaluru group');
        expect(out.html).toContain('{{first_name}}');
        expect(out.html).toContain('https://newbi.live/unsubscribe');
        expect(out.html).not.toMatch(/WHAT DROPS INSIDE|LIVE HUB|Agency Cut/i);
    });

    it('lists other cities but not the one being invited to', () => {
        const out = render('creator-group-invite', { ...base, otherGroups: [
            { city: 'Bengaluru', groupUrl: 'https://chat.whatsapp.com/abc' },
            { city: 'Mumbai', groupUrl: 'https://chat.whatsapp.com/mum' },
            { city: 'Pune', groupUrl: 'https://chat.whatsapp.com/pune', isActive: false },
        ] }, { origin: 'https://newbi.live' });
        expect(out.html).toContain('Not in Bengaluru?');
        expect(out.html).toContain('https://chat.whatsapp.com/mum');
        expect(out.html).not.toContain('https://chat.whatsapp.com/pune');
    });

    it('uses the admin message in place of the intro, sanitised', () => {
        const out = render('creator-group-invite', { ...base, messageHtml: '<p>Meetup this Saturday!</p><script>x()</script>' }, { origin: 'https://newbi.live' });
        expect(out.html).toContain('Meetup this Saturday!');
        expect(out.html).not.toContain('<script>');
        expect(out.html).not.toContain('Here’s your invite');
    });
});

describe('staff-written emails on the shared layout', () => {
    const opts = { origin: 'https://newbi.live' };

    it('inbox reply keeps the written body and the quoted message, no team sign-off', () => {
        const out = render('message-reply', { subject: 'Re: your message to Newbi', headerText: 'Thanks for reaching out', messageHtml: '<p>Hi Sam,</p><blockquote>On Monday, Sam wrote:<br/>Hello</blockquote>' }, opts);
        expect(out.subject).toBe('Re: your message to Newbi');
        expect(out.kind).toBe('transactional');
        expect(out.html).toContain('Thanks for reaching out');
        expect(out.html).toContain('Sam wrote:');
        expect(out.html).not.toContain('The newbi.live team');
        expect(out.html).not.toContain('/unsubscribe');
    });

    it('mailing campaign has hero, category, button and an unsubscribe link the queue can personalise', () => {
        const out = render('official-message', { subject: 'Hi {{first_name}}', headerText: 'Big news', messageHtml: '<p>Hello {{first_name}}</p>', category: 'UPDATES', heroImage: 'https://example.com/hero.jpg', ctaText: 'See it', ctaUrl: 'https://newbi.live/x' }, opts);
        expect(out.kind).toBe('marketing');
        expect(out.html).toContain('Big news');
        expect(out.html).toContain('UPDATES');
        expect(out.html).toContain('Hello {{first_name}}');
        expect(out.html).toContain('https://newbi.live/x');
        expect(out.html).toContain('https://newbi.live/unsubscribe');
        expect(out.html).not.toContain('icons8');
    });

    it('mailing campaign drops the button when it has no link', () => {
        const out = render('official-message', { headerText: 'Note', messageHtml: '<p>x</p>', ctaText: 'Go' }, opts);
        expect(out.html).not.toContain('Go&nbsp;&nbsp;&rarr;');
    });

    it('weekly newsletter uses the Newbi brand with a featured story and highlights', () => {
        const out = render('weekly-newsletter', {
            summary: 'Featuring The Tour',
            editorialHtml: '<p>Big week.</p>',
            sponsorHtml: '<p>Brought to you by X</p>',
            posts: [
                { title: 'The Tour', tag: 'News', text: 'It is happening.', image: 'https://example.com/a.jpg', url: 'https://newbi.live/concertzone/news/the-tour' },
                { title: 'Second story', tag: 'Gigs', thumb: 'https://example.com/b.jpg', url: 'https://newbi.live/concertzone/gigs/second' },
            ],
        }, opts);
        expect(out.sender).toBe('weekly');
        expect(out.html).toContain('/brand/newbi-logo-email.png');
        expect(out.html).not.toMatch(/Concert Zone|weekly_logo/);
        expect(out.html).toContain('Featuring The Tour');
        expect(out.html).toContain('https://newbi.live/concertzone/news/the-tour');
        expect(out.html).toContain('Second story');
        expect(out.html).toContain('Brought to you by X');
        expect(out.html).toContain('https://newbi.live/unsubscribe');
        expect(out.text).toContain('Read the story: https://newbi.live/concertzone/news/the-tour');
    });

    it('message-reply can be sent by staff from the admin', async () => {
        const { STAFF_TEMPLATES } = await import('../api/_lib/mail/templates/index.js');
        expect(STAFF_TEMPLATES.has('message-reply')).toBe(true);
        expect(STAFF_TEMPLATES.has('official-message')).toBe(false);
    });
});

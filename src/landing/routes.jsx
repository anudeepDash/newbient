/*
 * The landing site's pages. Each one is its own chunk; the client loads the
 * current page's chunk before hydrating, so the prerendered HTML is adopted
 * as-is, and later visits load on navigation.
 */

import { LANDING_ORIGIN as SITE, OG_IMAGES } from '../app/seo.js';
import { CASES, casePath } from './work/cases.js';

function lazyPage(loader) {
    let Component = null;
    let promise = null;
    const preload = () => {
        if (!promise) promise = loader().then((m) => { Component = m.default; return Component; });
        return promise;
    };
    function Page(props) {
        if (!Component) throw preload(); // suspends until the chunk is in
        return <Component {...props} />;
    }
    Page.preload = preload;
    return Page;
}

const CasePage = lazyPage(() => import('./pages/CaseStudyPage.jsx'));

export const LANDING_ROUTES = [
    {
        path: '/',
        featureId: 'home',
        Page: lazyPage(() => import('./pages/HomePage.jsx')),
        meta: {
            title: 'newbi.live — We bring you the nights you remember',
            description: 'Concerts, college fests, brand activations and creator campaigns across India, planned, produced and run end to end by the Newbi crew.',
        },
    },
    {
        path: '/work',
        featureId: 'home',
        Page: lazyPage(() => import('./pages/WorkPage.jsx')),
        meta: {
            title: 'Our work: festivals, campus tours and brand growth | newbi.live',
            description: 'Case studies from Newbi: Pinnaca 2026, Jasmine Sandlas, HP OMEN on 65 campuses, OnePlus, College Rivals, Reliance Digital and more, plus the shows we have worked on.',
        },
    },
    // One page per case study, /work/<slug>.
    ...CASES.map((c) => ({ path: casePath(c.slug), crumb: c.name, featureId: 'home', Page: CasePage, meta: c.meta })),
    {
        path: '/creator',
        featureId: 'influencer_public',
        Page: lazyPage(() => import('./pages/CreatorPage.jsx')),
        meta: {
            title: 'Creators — Brand deals, backstage access | newbi.live',
            description: 'Join the Newbi creator network: brand campaigns matched to your city, niche and audience, plus access to the shows we run. Free to join.',
            card: 'creator',
        },
    },
    {
        path: '/community',
        featureId: 'community',
        Page: lazyPage(() => import('./pages/CommunityPage.jsx')),
        meta: {
            title: 'Community — Get on the list | newbi.live',
            description: 'One account for guestlists, volunteer gigs, giveaways and passes at the shows Newbi runs. Sign in once; your QR code does the rest at the gate.',
            card: 'community',
        },
    },
    {
        path: '/campus',
        featureId: 'home',
        Page: lazyPage(() => import('./pages/CampusPage.jsx')),
        meta: {
            title: 'Campus: student prices, tasks and brand ambassadors | newbi.live',
            description: 'For college students: student prices on shows, tasks that earn points, and brand ambassador roles. For brands: a team of student ambassadors at colleges across India.',
            card: 'campus-app',
        },
    },
    {
        path: '/contact',
        featureId: 'contact',
        Page: lazyPage(() => import('../pages/Contact.jsx')),
        meta: {
            title: "Let's make some noise | newbi.live",
            description: 'Tell us what you are planning: a college activation, a live show or a creator campaign. We reply within a working day.',
            card: 'contact',
        },
    },
    {
        path: '/services',
        Page: lazyPage(() => import('../pages/Services.jsx')),
        meta: { title: 'Services and pricing | newbi.live', description: 'Event tickets, live production, brand activations, creator campaigns and campus programmes from Newbi, with pricing and delivery details.' },
    },
    {
        path: '/what-we-do',
        featureId: 'home',
        Page: lazyPage(() => import('./pages/WhatWeDoPage.jsx')),
        meta: {
            title: 'What we do: marketing, creators, campus and events | newbi.live',
            description: 'Marketing and social, creator campaigns, brand activations, PR, campus, events and artists from one team across India, for brands, colleges and organisers.',
        },
    },
    {
        path: '/refund-policy',
        Page: lazyPage(() => import('../pages/Refunds.jsx')),
        meta: { title: 'Cancellation and Refund Policy | newbi.live', description: 'When a cancellation or refund applies at Newbi, how to ask for one and how long it takes.' },
    },
    {
        path: '/terms',
        Page: lazyPage(() => import('../pages/Terms.jsx')),
        meta: { title: 'Terms of Service | newbi.live', description: 'The terms for using newbi.live, app.newbi.live and Newbi services.' },
    },
    {
        path: '/privacy',
        Page: lazyPage(() => import('../pages/Privacy.jsx')),
        meta: { title: 'Privacy Policy | newbi.live', description: 'How Newbi collects, uses and protects your data.' },
    },
];

export const findRoute = (pathname) => {
    const clean = (pathname || '/').replace(/\/+$/, '') || '/';
    return LANDING_ROUTES.find((r) => r.path === clean) || null;
};

export const canonicalUrl = (path) => `${SITE}${path === '/' ? '/' : path}`;

const CRUMBS = { '/work': 'Our work', '/creator': 'Creators', '/campus': 'Campus', '/contact': 'Contact', '/services': 'Services', '/what-we-do': 'What we do', '/refund-policy': 'Cancellation and Refund Policy', '/terms': 'Terms of Service', '/privacy': 'Privacy Policy' };

const ORGANIZATION = {
    '@type': 'Organization',
    '@id': `${SITE}/#organization`,
    name: 'Newbi',
    legalName: 'Newbi Entertainment & Marketing LLP',
    url: `${SITE}/`,
    logo: `${SITE}/brand/newbi-icon-512.png`,
    sameAs: ['https://www.instagram.com/newbi.live'],
};

// JSON-LD for a page: the site + organization on the home page, breadcrumbs on the rest.
function structuredData(route) {
    const url = canonicalUrl(route.path);
    const graph = route.path === '/'
        ? [
            { '@type': 'WebSite', '@id': `${SITE}/#website`, url: `${SITE}/`, name: 'newbi.live', inLanguage: 'en-IN', publisher: { '@id': `${SITE}/#organization` } },
            { ...ORGANIZATION, description: route.meta.description, areaServed: 'IN' },
        ]
        : [
            {
                '@type': route.path === '/contact' ? 'ContactPage' : 'WebPage',
                '@id': `${url}#webpage`, url, name: route.meta.title, description: route.meta.description,
                inLanguage: 'en-IN', isPartOf: { '@id': `${SITE}/#website` },
            },
            {
                '@type': 'BreadcrumbList',
                itemListElement: [
                    { '@type': 'ListItem', position: 1, name: 'Home', item: `${SITE}/` },
                    ...(route.crumb ? [{ '@type': 'ListItem', position: 2, name: CRUMBS['/work'], item: canonicalUrl('/work') }] : []),
                    { '@type': 'ListItem', position: route.crumb ? 3 : 2, name: route.crumb || CRUMBS[route.path] || route.meta.title, item: url },
                ],
            },
        ];
    return JSON.stringify({ '@context': 'https://schema.org', '@graph': graph }).replace(/</g, '\\u003c');
}

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

// Static <head> tags for a prerendered page.
export function headTags(route) {
    const { title, description, card = 'home' } = route.meta;
    const image = `${SITE}${route.meta.image || OG_IMAGES[card].path}`;
    const imageAlt = route.meta.image ? route.meta.imageAlt : OG_IMAGES[card].alt;
    const url = canonicalUrl(route.path);
    return [
        `<title>${esc(title)}</title>`,
        `<meta name="description" content="${esc(description)}" />`,
        `<link rel="canonical" href="${url}" />`,
        `<meta name="robots" content="index, follow, max-image-preview:large, max-snippet:-1" />`,
        `<meta property="og:type" content="website" />`,
        `<meta property="og:site_name" content="newbi.live" />`,
        `<meta property="og:locale" content="en_IN" />`,
        `<meta property="og:url" content="${url}" />`,
        `<meta property="og:title" content="${esc(title)}" />`,
        `<meta property="og:description" content="${esc(description)}" />`,
        `<meta property="og:image" content="${image}" />`,
        `<meta property="og:image:width" content="1200" />`,
        `<meta property="og:image:height" content="630" />`,
        `<meta property="og:image:type" content="image/jpeg" />`,
        `<meta property="og:image:alt" content="${esc(imageAlt)}" />`,
        `<meta name="twitter:card" content="summary_large_image" />`,
        `<meta name="twitter:site" content="@newbi_live" />`,
        `<meta name="twitter:title" content="${esc(title)}" />`,
        `<meta name="twitter:description" content="${esc(description)}" />`,
        `<meta name="twitter:image" content="${image}" />`,
        `<meta name="twitter:image:alt" content="${esc(imageAlt)}" />`,
        `<script type="application/ld+json">${structuredData(route)}</script>`,
    ].join('\n  ');
}

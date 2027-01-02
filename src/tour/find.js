/*
 * Finds the real thing on the page a tour step points at.
 *
 * A step's `target` is a CSS selector, or { text, within, on, starts, up }: the first
 * visible element whose label or own words are `text` ("Book tickets", a tab's name, a
 * section's heading). `up` then takes the nearest ancestor matching it (the whole section
 * under a heading), and `down` the first thing inside that. A list tries each in turn. Pointing at things by the words people see
 * means a tour needs no hooks added to the pages it visits.
 */

const LABELLED = 'button, a, h1, h2, h3, [role="tab"], summary, label';
const squash = (s) => String(s || '').replace(/\s+/g, ' ').trim();

export const isShown = (el) => {
    // Never the tour's own card.
    if (!el || !el.isConnected || el.closest('[data-tour-layer]')) return false;
    const box = el.getBoundingClientRect();
    if (box.width < 4 || box.height < 4) return false;
    // The Ask Newbi button is hidden while its N. is out giving the tour (tour.css), but its place can still be pointed at.
    if (el.classList.contains('nb-ask') && document.documentElement.classList.contains('nb-touring')) return true;
    const style = window.getComputedStyle(el);
    return style.visibility !== 'hidden' && style.display !== 'none' && Number(style.opacity) > 0.05;
};

const says = (el, text, starts) => [el.getAttribute('aria-label'), el.textContent].some((s) => {
    const said = squash(s);
    return said && (starts ? said.startsWith(text) : said === text);
});

const findOne = (target) => {
    if (typeof target === 'string') {
        for (const el of document.querySelectorAll(target)) if (isShown(el)) return el;
        return null;
    }
    const roots = target.within ? [...document.querySelectorAll(target.within)].filter(isShown) : [document];
    for (const root of roots) {
        for (const el of root.querySelectorAll(target.on || LABELLED)) {
            if (!says(el, target.text, target.starts) || !isShown(el)) continue;
            const at = (target.up && el.closest(target.up)) || el;
            if (!target.down) return at;
            const inner = [...at.querySelectorAll(target.down)].find(isShown);
            if (inner) return inner;
        }
    }
    return null;
};

/* `firstOnly`: just the first of a list, while the page may still be loading it. */
export const findTarget = (target, firstOnly = false) => {
    if (!target) return null;
    for (const one of Array.isArray(target) ? target.slice(0, firstOnly ? 1 : undefined) : [target]) {
        const el = findOne(one);
        if (el) return el;
    }
    return null;
};

/* Whether it stays put when the page scrolls (a bar, a sheet): then there's nothing to scroll to. */
export const isPinned = (el) => {
    for (let at = el; at && at !== document.body; at = at.parentElement) {
        if (window.getComputedStyle(at).position === 'fixed') return true;
    }
    return false;
};

const scrolls = (el, axis) => {
    const style = window.getComputedStyle(el);
    return /(auto|scroll)/.test(axis === 'x' ? style.overflowX : style.overflowY)
        && (axis === 'x' ? el.scrollWidth > el.clientWidth + 1 : el.scrollHeight > el.clientHeight + 1);
};
/* What scrolls it: the nearest list or sheet that does, the page, or null for something in a fixed bar. */
export const scrollerOf = (el, axis = 'y') => {
    for (let at = el.parentElement; at && at !== document.body && at !== document.documentElement; at = at.parentElement) {
        if (scrolls(at, axis)) return at;
        if (window.getComputedStyle(at).position === 'fixed') return null;
    }
    return axis === 'x' || isPinned(el) ? null : document.scrollingElement;
};

/* The part of the screen it can be seen in: under the page's header, or inside its sheet, above the sheet's own bar. */
export const viewOf = (el, scroller) => {
    const vh = window.innerHeight;
    if (!scroller || scroller === document.scrollingElement) return { from: window.innerWidth < 1024 ? 72 : 80, to: vh - 20 };
    const r = scroller.getBoundingClientRect();
    const from = Math.max(r.top, 0) + 12;
    let to = Math.min(r.bottom, vh) - 8;
    const box = el.getBoundingClientRect();
    const over = document.elementsFromPoint(Math.min(Math.max(box.left + box.width / 2, 1), window.innerWidth - 1), to - 6).find(x => !x.closest('[data-tour-layer]'));
    for (let at = over; at && at !== scroller && !at.contains(el); at = at.parentElement) {
        if (/^(sticky|fixed|absolute)$/.test(window.getComputedStyle(at).position) && !el.contains(at)) to = Math.min(to, at.getBoundingClientRect().top - 6);
    }
    return { from, to: Math.max(to, from + 60) };
};

/*
 * Where the N. lives on this page: the Ask Newbi button (src/app/ask/AskButton.jsx). Without
 * one (Ask Newbi not switched on for them, or the admin) it's the bottom corner, clear of the
 * tab bar on phones, and `button` is false: it has nothing to drop into, so it shrinks away there.
 */
export const homeSpot = () => {
    const button = [...document.querySelectorAll('button.nb-ask')].find(b => b.getBoundingClientRect().width > 8);
    if (button) {
        const r = button.getBoundingClientRect();
        return { x: r.left, y: r.top, size: r.width, button: true };
    }
    return { x: window.innerWidth - 76, y: window.innerHeight - (window.innerWidth < 1024 ? 156 : 84), size: 56, button: false };
};

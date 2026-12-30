import { createElement as h, forwardRef, useId } from 'react';

/*
 * The Newbi icon set. One drawing per icon, shown three ways:
 *
 *   <Ticket />                         solid (the default): filled shapes, details cut out
 *   <Ticket variant="line" />          outline, for quiet states such as an inactive tab
 *   <Ticket variant="sticker" accent="#FF4F8B" />   die-cut sticker for big spots
 *
 * Each file in this folder is named after the Lucide icon it replaces and takes
 * the same props (size, className, color, strokeWidth and anything an <svg>
 * takes), so swapping one in is a change of import path only. fill="none"
 * also gives the outline, as it did with Lucide.
 *
 * A drawing is a list of parts on a 24 x 24 grid:
 *   ['b', d, { ld, halo, o }]  body: a closed shape. ld = the open outline to
 *                              stroke where part of it sits behind another
 *                              body; halo = cut a gap into what is under it;
 *                              o = stays a ring when solid (a search lens)
 *   ['l', d, { halo }]         line: a stroke outside any body
 *   ['d', d]                   detail: a stroke inside a body (cut out when solid)
 *   ['c', d, { ld }]           cut: a closed hole inside a body
 *   ['o', cx, cy, r, inside]   dot
 */

const INK = '#0b0d12';
const P = (key, d, props) => h('path', { key, d, ...props });

const outline = (parts, sw, color) => parts.map((e, i) => (e[0] === 'o'
    ? h('circle', { key: i, cx: e[1], cy: e[2], r: e[3], fill: color, stroke: 'none' })
    : P(i, (e[2] && e[2].ld) || e[1], { fill: 'none', stroke: color, strokeWidth: sw })));

const solid = (parts, id) => {
    const m = [];
    parts.forEach((e, i) => {
        const o = e[2] || {};
        if (e[0] === 'b') {
            if (o.halo) m.push(P(`${i}h`, e[1], { fill: '#000', stroke: '#000', strokeWidth: 4.8 }));
            m.push(o.o ? P(i, e[1], { fill: 'none', stroke: '#fff', strokeWidth: 2.9 }) : P(i, e[1], { fill: '#fff', stroke: '#fff', strokeWidth: 2 }));
        } else if (e[0] === 'l') {
            if (o.halo) m.push(P(`${i}h`, e[1], { fill: 'none', stroke: '#000', strokeWidth: 5 }));
            m.push(P(i, e[1], { fill: 'none', stroke: '#fff', strokeWidth: 2.3 }));
        } else if (e[0] === 'd') m.push(P(i, e[1], { fill: 'none', stroke: '#000', strokeWidth: 1.9 }));
        else if (e[0] === 'c') m.push(P(i, e[1], { fill: '#000', stroke: '#000', strokeWidth: 0.6 }));
        else m.push(h('circle', { key: i, cx: e[1], cy: e[2], r: e[3], fill: e[4] ? '#000' : '#fff' }));
    });
    return [
        h('mask', { key: 'm', id }, m),
        h('rect', { key: 'r', width: 24, height: 24, fill: 'currentColor', stroke: 'none', mask: `url(#${id})` }),
    ];
};

const sticker = (parts, accent) => {
    const back = [], top = [];
    parts.forEach((e, i) => {
        const o = e[2] || {};
        if (e[0] === 'o') {
            if (!e[4]) back.push(h('circle', { key: i, cx: e[1], cy: e[2], r: e[3] + 2.4, fill: '#fff' }));
            top.push(h('circle', { key: i, cx: e[1], cy: e[2], r: e[3], fill: INK }));
        } else if (e[0] === 'b') {
            back.push(P(i, e[1], { fill: '#fff', stroke: '#fff', strokeWidth: 5.8 }));
            top.push(P(i, e[1], { fill: accent, stroke: INK, strokeWidth: 1.7 }));
        } else if (e[0] === 'l') {
            back.push(P(i, e[1], { fill: 'none', stroke: '#fff', strokeWidth: 5.8 }));
            top.push(P(i, e[1], { fill: 'none', stroke: INK, strokeWidth: 1.7 }));
        } else top.push(P(i, o.ld || e[1], { fill: 'none', stroke: INK, strokeWidth: 1.7 }));
    });
    return [h('g', { key: 'b' }, back), h('g', { key: 't' }, top)];
};

export const icon = (name, parts) => {
    const linesOnly = !parts.some(e => e[0] === 'b');
    const Icon = forwardRef(({ size = 24, variant, accent = '#39FF14', strokeWidth, color, fill, absoluteStrokeWidth, className, style, ...rest }, ref) => {
        const id = `nb${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
        const v = variant || (fill === 'none' ? 'line' : 'solid');
        let kids;
        if (v === 'sticker') kids = sticker(parts, accent);
        else if (v === 'line') kids = outline(parts, strokeWidth || 2.2, 'currentColor');
        else if (linesOnly) kids = outline(parts, strokeWidth ? Math.max(2, strokeWidth) : 2.3, 'currentColor');
        else kids = solid(parts, id);
        const css = { ...(color && color !== 'currentColor' ? { color } : null), ...(v === 'sticker' ? { overflow: 'visible', filter: 'drop-shadow(0 1px 1.5px rgba(0,0,0,0.28))' } : null), ...style };
        return h('svg', {
            ref,
            xmlns: 'http://www.w3.org/2000/svg',
            width: size,
            height: size,
            viewBox: '0 0 24 24',
            fill: 'none',
            strokeLinecap: 'round',
            strokeLinejoin: 'round',
            'aria-hidden': rest['aria-label'] ? undefined : true,
            className: className ? `nb-icon nb-icon-${name} ${className}` : `nb-icon nb-icon-${name}`,
            style: css,
            ...rest,
        }, kids);
    });
    Icon.displayName = `Icon(${name})`;
    return Icon;
};

/* A Lucide icon not redrawn yet: a heavier stroke so it sits with the set. */
export const bold = (Lucide) => {
    const Icon = forwardRef(({ strokeWidth, variant, accent, ...rest }, ref) => h(Lucide, { ref, strokeWidth: strokeWidth || 2.4, ...rest }));
    Icon.displayName = `Bold(${Lucide.displayName || 'Lucide'})`;
    return Icon;
};

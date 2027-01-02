/*
 * How a scene of the tour is framed: where the page should scroll to, what is lit, and where
 * the N.'s bubble sits. Worked out once, before anything moves, so the film makes one clean
 * move to it (TourLayer.jsx). Plain numbers in and out, so it can be tested.
 *
 * Boxes are { x, y, w, h } in the window.
 */

export const PAD = 8; // room round the lit thing
export const N = 52; // the N. while it travels
const HANG = N * 0.55; // how far it stands out of the bubble's edge
const GAP = 8;
const EDGE = 12;
const LIP = 8; // under the bubble, at the foot of the screen
const TIGHT = 6; // the least between the two: only the N. leans on the lit thing

export const clamp = (n, lo, hi) => Math.min(Math.max(n, lo), Math.max(lo, hi));
export const bubbleWidth = (vw) => Math.min(vw - 24, 430);

/* The room there is: the window, less a lit tab's bar at the top (laptops) or the bottom (phones). */
const roomOf = ({ tab, vh }) => {
    const low = Boolean(tab) && tab.y > vh / 2;
    return { top: tab && !low ? tab.y + tab.h + GAP : EDGE, bottom: low ? tab.y - EDGE : vh - LIP, low };
};
const padded = (box, vw) => {
    const x = clamp(box.x - PAD, 4, vw - 12);
    return { x, y: box.y - PAD, w: Math.max(0, Math.min(box.x + box.w + PAD, vw - 4) - x), h: box.h + PAD * 2 };
};
const beside = (lit, vw) => {
    const need = bubbleWidth(vw) + HANG + GAP + EDGE;
    return vw - (lit.x + lit.w) >= need ? 'right' : lit.x >= need ? 'left' : null;
};

/*
 * How far to scroll so the thing and the bubble both fit: 0 if they do already.
 * `from` and `to`: the part of the screen the thing can be seen in (under the header, above a sheet's own bar).
 */
export const scrollFor = ({ box, tab, vw, vh, bubbleH, from, to }) => {
    const lit = padded(box, vw);
    const room = roomOf({ tab, vh });
    const need = bubbleH + HANG + GAP;
    const seen = lit.y >= from && lit.y + lit.h <= Math.min(to, room.bottom);
    if (seen && (lit.y + lit.h + TIGHT + bubbleH <= room.bottom || lit.y - need >= room.top || beside(lit, vw))) return 0;
    const end = Math.min(to, room.bottom - need);
    const spare = end - from - lit.h;
    // With room for both, a little down from the top; otherwise as high as it goes.
    return Math.round(lit.y - (from + Math.max(0, spare * 0.3)));
};

/* → { hole, spot }: what's lit, and the bubble's corner with the side of the lit thing it's on. */
export const frameOf = ({ box, tab, vw, vh, bubbleH, whole = false }) => {
    const width = bubbleWidth(vw);
    if (!box) return { hole: null, spot: { x: (vw - width) / 2, y: clamp(vh * 0.42 - bubbleH / 2, 70, vh - bubbleH - 40), side: 'below' } };
    const room = roomOf({ tab, vh });
    const need = bubbleH + HANG + GAP;
    const full = padded(box, vw);
    const y = clamp(full.y, 4, vh - 12);
    const lit = { x: full.x, y, w: full.w, h: Math.max(0, Math.min(full.y + full.h, (room.low ? room.bottom : vh - 4)) - y) };
    const x = clamp(lit.x + lit.w / 2 - width / 2, EDGE, vw - width - EDGE);
    const at = (hole, side, spotX, spotY) => ({ hole, spot: { x: spotX, y: spotY, side } });
    if (lit.y + lit.h + TIGHT + bubbleH <= room.bottom) return at(lit, 'below', x, Math.min(lit.y + lit.h + HANG + GAP, room.bottom - bubbleH));
    if (lit.y - need >= room.top) return at(lit, 'above', x, lit.y - need);
    const side = beside(lit, vw);
    const along = clamp(lit.y + Math.min(lit.h * 0.2, 40), room.top, room.bottom - bubbleH);
    if (side) return at(lit, side, side === 'right' ? lit.x + lit.w + HANG + GAP : lit.x - HANG - GAP - width, along);
    // No room round it: light as much of its top as leaves room for the bubble under it.
    const h = room.bottom - need - lit.y;
    if (!whole && h >= 120) return at({ ...lit, h }, 'below', x, lit.y + h + HANG + GAP);
    return at(lit, 'below', x, room.bottom - bubbleH);
};

/* Where the N. stands on the bubble's edge, by the middle of the lit thing. */
export const perchOf = ({ hole, spot, vw, bubbleH }) => {
    const width = bubbleWidth(vw);
    if (spot.side === 'right') return { x: spot.x - HANG, y: spot.y + 22 };
    if (spot.side === 'left') return { x: spot.x + width - N + HANG, y: spot.y + 22 };
    const x = hole ? clamp(hole.x + hole.w / 2 - N / 2, spot.x + 14, spot.x + width - N - 14) : spot.x + 14;
    return { x, y: spot.side === 'below' ? spot.y - HANG : spot.y + bubbleH - N + HANG };
};

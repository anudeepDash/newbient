import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useLocation, useNavigate } from 'react-router-dom';
import X from '../icons/x';
import ChevronRight from '../icons/chevron-right';
import Sticker from '../components/brand/Sticker';
import { cn } from '../lib/utils';
import { findTarget, homeSpot, scrollerOf, viewOf } from './find';
import { N, bubbleWidth, clamp, frameOf, perchOf, scrollFor } from './frame';
import { Newbi, Sentence } from './Newbi';
import { GO, LINK } from './look';
import { markTourSeen, startTour, stepTour, stopTour, useTour } from './store';
import './tour.css';

/*
 * The live tour, shot like a film. The N. lifts out of the Ask Newbi button, the screen
 * goes to letterbox, and it flies across the real app to each thing a scene is about,
 * which stays lit while everything else falls dark. It says its line in a bubble. Where
 * a scene is something you do (open a show, tap the flame), you tap the real thing
 * yourself and the film carries on. At the end it flies home to its button.
 *
 * Mounted once in each shell (the app, the admin, the client dashboard) with that shell's
 * tours; it draws nothing unless one of them is running (store.js).
 *
 *   tours     { id: { id, title, steps, next } }
 *   toPath    a step's path → the address on this host (appPath in the app)
 *   fromPath  the address → a step's path (stripAppBase in the app)
 *   nextOf    (id) → the id of the tour to offer at the end; `next` on the tour if not given
 *   keepsIn   (tour) → (step) → whether this person gets that step
 *   acts      { name: () => undo }, for a step's `act`
 *   keep      { target, line }: where the tours are kept, lit and said at the end of every one
 *
 * A step: { path, target, title, body, click, go, inside, optional, missing }
 *   path      the page it's on; the film cuts there when the scene starts
 *   target    what to light up (find.js); none, or nothing found, and the N. talks from mid-screen
 *   also      a second thing to light with it: the tab this page is under, in its bar
 *   whole     never lit in part (a QR code), even if the bubble has to sit over it
 *   click     a scene you do: the lit thing takes your tap, and that moves the film on
 *   go        the words on the button that does it for you ("Open it")
 *   inside    true while the scene is inside a sheet a tap opened: leaving it closes the sheet
 *   optional  passed over when its target isn't on the page (a part some people don't have)
 *   missing   a line for when the target isn't there
 *   home      the N. goes back into its own button to talk about it, with the real button showing
 *   act       the name of something to set up as the scene starts (`acts`), undone when its sheet closes
 *   needs     a selector: left out when nothing on the page matches as the tour starts
 *   anything else `keeps(step)` decides (tabs someone doesn't have): left out, and not counted
 */

const GLIDE_MS = 720;
const EASE = 'cubic-bezier(0.65, 0, 0.35, 1)'; // a camera move: slow out, slow in
// The N.'s flight. Across and down are eased differently, so it leaves on a curve: it dips,
// swings out, sails a little past where it's going and settles back. It turns once on the way.
const FLY_MS = 880;
const EASE_X = 'cubic-bezier(0.5, 0, 0.2, 1)';
const EASE_Y = 'cubic-bezier(0.34, -0.22, 0.28, 1.2)';
const LAUNCH_MS = 620; // it winds up on its button before it goes
const GATHER_MS = 430; // and swallows its bubble before it heads home
const HOME_MS = 1180; // the way home: up over the app, two turns, and down into its button
// What it leaves behind in the air: [how far behind in ms, size, how solid]
const TRAIL = [[45, 0.62, 0.9], [90, 0.52, 0.7], [140, 0.43, 0.52], [195, 0.34, 0.36], [255, 0.26, 0.22], [320, 0.19, 0.12]];

const still = () => typeof window !== 'undefined' && Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);

/* A line said a few letters at a time; a tap on it says the rest at once. */
const useSpoken = (text, on) => {
    const [n, setN] = useState(0);
    useEffect(() => {
        if (!on) { setN(0); return undefined; }
        if (still()) { setN(text.length); return undefined; }
        let at = 0;
        const timer = setInterval(() => { at += 3; setN(at); if (at >= text.length) clearInterval(timer); }, 22);
        return () => clearInterval(timer);
    }, [text, on]);
    return [text.slice(0, n), n < text.length, () => setN(text.length)];
};

/* A rounded box as a path, for cutting a lit thing out of the dark. Always the same shape of path, so one glides into the next. */
const boxPath = ({ x, y, w, h, round }) => {
    const r = Math.max(0.01, Math.min(round, w / 2, h / 2));
    return `M${x + r} ${y}H${x + w - r}A${r} ${r} 0 0 1 ${x + w} ${y + r}V${y + h - r}A${r} ${r} 0 0 1 ${x + w - r} ${y + h}H${x + r}A${r} ${r} 0 0 1 ${x} ${y + h - r}V${y + r}A${r} ${r} 0 0 1 ${x + r} ${y}Z`;
};

/* A card in a row that scrolls sideways, brought to the middle of it. At once: it's still in the dark. */
const centreAcross = (el) => {
    const r = el.getBoundingClientRect();
    if (r.left >= 8 && r.right <= window.innerWidth - 8) return;
    const row = scrollerOf(el, 'x');
    if (row) row.scrollTo({ left: row.scrollLeft + r.left + r.width / 2 - (row.getBoundingClientRect().left + row.clientWidth / 2), behavior: 'instant' });
};
/* The page's half of a camera move: the same time and easing as the light's (EASE), so they arrive together. Returns its stop. */
const pan = (scroller, by, done) => {
    const from = scroller.scrollTop;
    const began = performance.now();
    let frame = 0;
    const step = (now) => {
        const t = Math.min(1, Math.max(0, now - began) / GLIDE_MS);
        scroller.scrollTo({ top: from + by * (t < 0.5 ? 4 * t ** 3 : 1 - ((2 - 2 * t) ** 3) / 2), behavior: 'instant' });
        if (t < 1) frame = requestAnimationFrame(step); else done();
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
};
const boxOf = (el) => { const r = el.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; };
const near = (a, b) => (!a || !b ? !a === !b : ['x', 'y', 'w', 'h'].every(k => Math.abs(a[k] - b[k]) < 1.5));

const sendEscape = () => window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));

/* Something in flight: moved across and down by two boxes, each with its own easing, which is what bends the path. */
const Flyer = ({ x, y, fly, behind = 0, arc = 0, children }) => (
    <div aria-hidden="true" className="pointer-events-none absolute left-0 top-0" style={{ transform: `translate3d(${Math.round(x)}px, 0, 0)`, transition: fly ? `transform ${FLY_MS}ms ${EASE_X} ${behind}ms` : 'none' }}>
        <div style={{ transform: `translate3d(0, ${Math.round(y)}px, 0)`, transition: fly ? `transform ${FLY_MS}ms ${arc ? EASE : EASE_Y} ${behind}ms` : 'none' }}>
            {/* `arc`: how high it leaps on the way home, on top of wherever it's going. */}
            <div className={arc ? 'nb-tour-arc' : undefined} style={arc ? { '--nb-arc': `${arc}px`, animationDuration: `${HOME_MS}ms`, animationDelay: `${behind}ms` } : undefined}>{children}</div>
        </div>
    </div>
);

const Run = ({ tour: whole, at, next, toPath, fromPath, keeps, keep, acts }) => {
    // Settled once, as the film starts, so the scenes don't renumber while it plays.
    const [tour] = useState(() => ({ ...whole, steps: whole.steps.filter(s => keeps(s) && (!s.needs || document.querySelector(s.needs))) }));
    const navigate = useNavigate();
    const location = useLocation();
    const total = tour.steps.length;
    const i = Math.min(at.i, total - 1);
    const step = tour.steps[i];
    const last = i === total - 1;

    // 'launch' (the N. winds up on its button), 'play', 'wrap' (the closing card), 'home' (the N. flying back)
    const [phase, setPhase] = useState(at.i === 0 ? 'launch' : 'play');
    // The framing of the scene: what's lit, the tab lit with it, and the bubble's height it was worked out for.
    // It stays as it was until the next scene is ready, so nothing moves twice.
    const [shot, setShot] = useState({ box: null, tab: null, round: 0, bubbleH: 210, home: false });
    const { box } = shot;
    const [arrived, setArrived] = useState(false); // the N. has landed and may speak
    const [cut, setCut] = useState(false); // black, while the page changes under it
    const [glide, setGlide] = useState(true);
    const [aloft, setAloft] = useState(false); // the N. has left its button
    const [turns, setTurns] = useState(0); // one turn for every flight
    const [arc, setArc] = useState(0);
    const [gathering, setGathering] = useState(false); // the N. pulling its bubble in, about to go home
    const [keepBox, setKeepBox] = useState(undefined); // where the tours are kept, lit at the end; undefined until looked for, null without one
    const [wrapH, setWrapH] = useState(230); // the closing card's height
    // Where the N. lives, looked up again when it's needed: the button is redrawn as pages change.
    const [home, setHome] = useState(homeSpot);
    const targetRef = useRef(null);
    const bubbleRef = useRef(null);
    const flyerRef = useRef(null);
    const insideRef = useRef(false);
    const fresh = useRef(true); // the page may still be loading round the first scene
    const live = useRef({});
    const playing = phase === 'play';
    live.current = { step, at, i, playing, cut, here: fromPath(location.pathname) };
    const wrapped = phase === 'wrap';

    // The real button steps aside while its N. is out (tour.css hides it; find.js can still point at its place).
    useEffect(() => {
        document.documentElement.classList.add('nb-touring');
        return () => document.documentElement.classList.remove('nb-touring');
    }, []);

    // It starts at once: the N. winds up, and goes.
    useEffect(() => {
        if (phase !== 'launch') return undefined;
        const timer = setTimeout(() => setPhase('play'), still() ? 0 : LAUNCH_MS);
        return () => clearTimeout(timer);
    }, [phase]);


    // Cut to the scene's page.
    useEffect(() => {
        const { step: now } = live.current;
        const cameFromInside = insideRef.current;
        insideRef.current = Boolean(now.inside);
        const go = () => {
            if (now.path == null || live.current.here === now.path) return;
            setCut(true);
            navigate(toPath(now.path));
        };
        // A sheet that's a page of its own goes back as it closes: let it, or the two cross over.
        if (!cameFromInside || now.inside) { go(); return undefined; }
        const timer = setTimeout(go, 480);
        return () => clearTimeout(timer);
        // Only when the scene changes: a scene's own tap may move on from that page.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [tour.id, i]);

    // The page holds still while the film plays: it's the camera that moves it.
    const filming = phase !== 'home';
    useEffect(() => {
        if (!filming) return undefined;
        const hold = (e) => { if (e.cancelable) e.preventDefault(); };
        document.addEventListener('wheel', hold, { passive: false });
        document.addEventListener('touchmove', hold, { passive: false });
        return () => { document.removeEventListener('wheel', hold); document.removeEventListener('touchmove', hold); };
    }, [filming]);

    // Find the scene's target, wait until it has stopped moving (a page loading, a sheet sliding up), then
    // work out the framing once and go there: the light, the bubble and the page in one move.
    useEffect(() => {
        if (at.i >= total) return undefined;
        let alive = true;
        let frame = 0;
        let n = 0;
        let el = null;
        let tabEl = null;
        let landed = false;
        let last = null; // where things were a frame ago, and since when
        let still0 = performance.now();
        let planned = null; // where the framing expects them
        let panning = null;
        let takes = 0;
        let gliding = 0;
        const began = performance.now();
        // How long a part may take to turn up: a page to load, a sheet to open, or it's there already.
        const first = live.current.step;
        const loading = (first.path != null && live.current.here !== first.path) || fresh.current;
        const patience = first.act ? 3600 : loading ? 2800 : first.inside ? 1500 : 700;
        fresh.current = false;
        targetRef.current = null;
        setArrived(false);
        const settle = () => {
            setGlide(true);
            clearTimeout(gliding);
            gliding = setTimeout(() => { if (alive) setGlide(false); }, still() ? 0 : FLY_MS + 40);
        };
        // The N. takes off for this scene (only once the film is playing), and may speak when it lands.
        const land = () => {
            setCut(false);
            settle();
            if (landed) return;
            landed = true;
            setAloft(true);
            setTurns(t => t + 1);
            // It speaks as it touches down; the flight is let finish before things stop gliding.
            setTimeout(() => { if (alive) setArrived(true); }, still() ? 0 : FLY_MS - 150);
        };
        const shoot = (now) => {
            takes += 1;
            const vw = window.innerWidth;
            const vh = window.innerHeight;
            const bubbleH = bubbleRef.current?.offsetHeight || 210;
            const tab = tabEl ? boxOf(tabEl) : null;
            let here = el ? boxOf(el) : null;
            const scroller = el && !now.home ? scrollerOf(el) : null;
            if (scroller) {
                const want = scrollFor({ box: here, tab, vw, vh, bubbleH, ...viewOf(el, scroller) });
                const by = clamp(want, -scroller.scrollTop, scroller.scrollHeight - scroller.clientHeight - scroller.scrollTop);
                if (Math.abs(by) > 2) {
                    here = { ...here, y: here.y - by };
                    // While it's black nobody sees the page move, so it's simply there.
                    if (still() || live.current.cut) scroller.scrollTo({ top: scroller.scrollTop + by, behavior: 'instant' });
                    else panning = pan(scroller, by, () => { panning = null; last = null; });
                }
            }
            planned = { box: here, tab, vw, vh };
            if (now.home) setHome(homeSpot());
            const round = el ? Math.min(28, (parseFloat(window.getComputedStyle(el).borderTopLeftRadius) || 10) + 8) : 0;
            setShot({ box: here, tab, round, bubbleH, home: Boolean(now.home && here) });
            land();
        };
        const tick = () => {
            if (!alive) return;
            const { step: now, at: from, playing: on } = live.current;
            const time = performance.now();
            const waited = time - began;
            if (!panning) {
                // Once it's lit it stays the one, unless the page takes it away.
                if ((!el && n % 6 === 0) || (el && !el.isConnected)) {
                    // Not until we're on its page: the last one may have something that looks the same.
                    const onPage = now.path == null || live.current.here === now.path || waited > 1500;
                    // And while the page loads, hold out a moment for the one we'd rather show.
                    el = onPage ? findTarget(now.target, loading && waited < 1000) : null;
                    targetRef.current = el;
                    if (el) centreAcross(el);
                }
                if (now.also && (!tabEl || !tabEl.isConnected) && n % 6 === 0) tabEl = findTarget(now.also);
                const at0 = { box: el ? boxOf(el) : null, tab: tabEl ? boxOf(tabEl) : null };
                if (!last || !near(at0.box, last.box) || !near(at0.tab, last.tab)) { last = at0; still0 = time; }
                const calm = time - still0 > 160;
                if (on && bubbleRef.current) {
                    if (el) {
                        const moved = planned && (!near(at0.box, planned.box) || !near(at0.tab, planned.tab) || planned.vw !== window.innerWidth || planned.vh !== window.innerHeight);
                        if (!landed ? waited > 200 && (calm || waited > 2200) : moved && calm && takes < 8) shoot(now);
                    } else if (!now.target) {
                        if (!landed && waited > 300) shoot(now);
                    } else if (!landed && waited > patience) {
                        // Not on this page for this person: pass it over the way they were going, or say so.
                        if (now.optional) { stepTour(from.dir < 0 && live.current.i > 0 ? -1 : 1); return; }
                        shoot(now);
                    }
                }
            }
            n += 1;
            frame = requestAnimationFrame(tick);
        };
        frame = requestAnimationFrame(tick);
        return () => { alive = false; cancelAnimationFrame(frame); clearTimeout(gliding); panning?.(); };
    }, [tour.id, i, at.i, total]);

    // The end: light up where the tours are kept, so the last thing they see is where to find this again.
    useEffect(() => {
        if (!wrapped) return undefined;
        if (!keep?.target) { setKeepBox(null); return undefined; }
        let frame = 0;
        const follow = () => {
            const el = findTarget(keep.target);
            const r = el?.getBoundingClientRect();
            setKeepBox(b => (!r ? null : b && Math.abs(b.x - r.left) < 0.5 && Math.abs(b.y - r.top) < 0.5 && Math.abs(b.w - r.width) < 0.5 ? b : { x: r.left, y: r.top, w: r.width, h: r.height, round: 28 }));
            frame = requestAnimationFrame(follow);
        };
        // A moment for a sheet to close first: the tab bar may be behind it.
        const timer = setTimeout(follow, 320);
        return () => { clearTimeout(timer); cancelAnimationFrame(frame); };
    }, [wrapped, keep]);

    // A scene's own set-up (an example in the chat), once, kept until the sheet it's in closes.
    const undo = useRef(null);
    const acted = useRef(null);
    useEffect(() => {
        if (!playing || !step.act || acted.current === step.act) return undefined;
        const timer = setTimeout(() => { acted.current = step.act; undo.current = acts?.[step.act]?.() || null; }, 500);
        return () => clearTimeout(timer);
    }, [playing, step, acts]);
    const tidy = useCallback(() => { const u = undo.current; undo.current = null; acted.current = null; if (u) setTimeout(u, 400); }, []);

    // The real Ask Newbi button shows again while the N. is back in it, talking about it.
    const docked = Boolean(playing && step.home && arrived);
    useEffect(() => {
        document.documentElement.classList.toggle('nb-tour-athome', docked);
        return () => document.documentElement.classList.remove('nb-tour-athome');
    }, [docked]);

    // Leaving a scene inside a sheet for one that isn't closes the sheet.
    const leave = useCallback((to) => { if (step.inside && !(to && to.inside)) { sendEscape(); tidy(); } }, [step, tidy]);
    // A scene that couldn't be shown was passed over past the end: that's the film done, and whatever it opened is closed.
    useEffect(() => {
        if (at.i < total || phase !== 'play') return;
        if (step.inside) { sendEscape(); tidy(); }
        markTourSeen(tour.id);
        setPhase('wrap');
    }, [at.i, total, phase, tour.id, step, tidy]);
    const onward = useCallback(() => {
        if (last) { markTourSeen(tour.id); setGlide(true); setTurns(t => t + 1); setPhase('wrap'); } else stepTour(1);
    }, [last, tour.id]);
    const goNext = useCallback(() => {
        if (!playing || gathering) return;
        const el = targetRef.current;
        leave(tour.steps[i + 1]);
        if (step.click && el) el.click();
        onward();
    }, [playing, gathering, leave, tour.steps, i, step, onward]);
    const goBack = useCallback(() => { if (playing && !gathering && i > 0) { leave(tour.steps[i - 1]); stepTour(-1); } }, [playing, gathering, leave, tour.steps, i]);
    // The take-off run backwards: the N. swallows its bubble and swells, leaps up over the app while the light
    // closes in on its button, drops in with two rings, and the real button bounces awake as the dark lifts.
    const end = useCallback(() => {
        if (phase === 'home' || gathering) return;
        if (playing) leave(null);
        setGathering(true);
        setTimeout(() => {
            setHome(homeSpot());
            setGlide(true);
            setTurns(t => t + 2);
            // As high as there's room for above where it's leaving from.
            setArc(still() ? 0 : clamp((flyerRef.current?.getBoundingClientRect().top || 0) - 70, 70, 330));
            setPhase('home');
            setTimeout(() => {
                stopTour();
                const root = document.documentElement;
                root.classList.add('nb-docked');
                setTimeout(() => root.classList.remove('nb-docked'), 700);
            }, still() ? 0 : HOME_MS + 440);
        }, still() || phase === 'launch' ? 0 : GATHER_MS);
    }, [phase, gathering, playing, leave]);
    const nextFilm = useCallback(() => { startTour(next.id); }, [next]);

    // A scene you do: the lit thing takes the tap itself, and that moves the film on.
    useEffect(() => {
        if (!playing || !step.click) return undefined;
        const onClick = (e) => {
            const el = targetRef.current;
            if (!e.isTrusted || !el || !(el === e.target || el.contains(e.target))) return;
            leave(tour.steps[i + 1]);
            setTimeout(onward, 0);
        };
        document.addEventListener('click', onClick, true);
        return () => document.removeEventListener('click', onClick, true);
    }, [playing, step, leave, tour.steps, i, onward]);

    useEffect(() => {
        const onKey = (e) => {
            if (!e.isTrusted) return; // our own Escape, sent to close a sheet
            if (e.key === 'Escape') end();
            else if (phase === 'launch') return;
            else if (e.key === 'ArrowRight') goNext();
            else if (e.key === 'ArrowLeft') goBack();
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [end, goNext, goBack, phase]);

    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const homing = phase === 'home';
    const atHome = playing && shot.home;
    const bubbleW = bubbleWidth(vw);
    const bubbleH = wrapped ? wrapH : shot.bubbleH;
    // At home, room for the "Ask" bubble on the button's shoulder too.
    // The closing card: the light stays on the last thing until it can go straight to where the tours are kept.
    const closing = wrapped && keepBox === undefined;
    const spotBox = wrapped ? (closing ? box : keepBox) : !playing ? null : atHome ? { x: box.x - 24, y: box.y - 16, w: box.w + 24, h: box.h + 16 } : box;
    const lit = Boolean(spotBox);
    const tab = playing && aloft && shot.tab ? { x: shot.tab.x - 3, y: shot.tab.y - 3, w: shot.tab.w + 6, h: shot.tab.h + 6, round: 99 } : null;
    const { hole: framed, spot } = frameOf({ box: spotBox, tab, vw, vh, bubbleH, whole: step.whole });
    useLayoutEffect(() => { if (wrapped && bubbleRef.current) setWrapH(bubbleRef.current.offsetHeight); }, [wrapped]);

    // The lit area. With no target it closes to nothing, mid-screen.
    const hole = framed ? { ...framed, round: atHome ? 30 : wrapped && !closing ? 28 : shot.round }
    // Going home, the light closes to a circle round the button, and the N. drops into it.
        : homing ? { x: home.x - 6, y: home.y - 6, w: home.size + 12, h: home.size + 12, round: home.size }
        // Until the N. has left its button the light is shut there, so it opens out from the button as the N. goes.
            : aloft ? { x: vw / 2, y: vh * 0.42, w: 0, h: 0, round: 0 } : { x: home.x + home.size / 2, y: home.y + home.size / 2, w: 0, h: 0, round: 0 };
    // The tab's own cut. Without one it shrinks away where it was.
    const lastTab = useRef({ x: vw / 2, y: 0, w: 0, h: 0, round: 0 });
    if (tab) lastTab.current = { x: tab.x + tab.w / 2, y: tab.y + tab.h / 2, w: 0, h: 0, round: 0 };

    // Until it takes off, and once it heads home, the N. is on its button (measured from its middle, so it can turn and swell in place).
    const away = phase === 'launch' || phase === 'home';
    const grounded = away || !aloft || atHome;
    const nb = grounded
        ? { x: home.x + (home.size - N) / 2, y: home.y + (home.size - N) / 2, scale: home.size / N }
        : { ...perchOf({ hole: framed, spot, vw, bubbleH }), scale: 1 };
    const fly = (glide || away) && !still();

    const [said, speaking, sayAll] = useSpoken(step.body, arrived && playing);
    // Place and size on the same clock: moved by `transform`, the browser runs the place apart from the size and the two shake.
    const lightMove = glide && !still() ? ['left', 'top', 'width', 'height', 'border-radius', 'clip-path'].map(k => `${k} ${GLIDE_MS}ms ${EASE}`).join(', ') : 'none';
    const at4 = ({ x, y, w, h }) => ({ left: x, top: y, width: w, height: h });
    // The letterbox steps aside for a thing that sits under it (a top bar, the tabs).
    const barTop = phase !== 'home' && !(lit && hole.y < 40) && !(tab && tab.y < 60);
    const barBottom = phase !== 'home' && !(lit && hole.y + hole.h > vh - 40) && !(tab && tab.y + tab.h > vh - 60);
    const free = lit && step.click && arrived; // your tap goes through to the lit thing

    return createPortal(
        <div className={cn('nb-tour pointer-events-none fixed inset-0 z-[1000]', phase === 'home' && 'nb-tour-out')} data-tour-layer>
            {/* Keeps taps off the page, except on the thing a scene asks you to tap. */}
            {free ? (
                <>
                    <div className="pointer-events-auto absolute inset-x-0 top-0" style={{ height: hole.y }} />
                    <div className="pointer-events-auto absolute inset-x-0 bottom-0" style={{ top: hole.y + hole.h }} />
                    <div className="pointer-events-auto absolute left-0" style={{ top: hole.y, height: hole.h, width: hole.x }} />
                    <div className="pointer-events-auto absolute right-0" style={{ top: hole.y, height: hole.h, left: hole.x + hole.w }} />
                </>
            ) : <div className="pointer-events-auto absolute inset-0" />}

            {/* The dark, with the lit thing and its tab cut out of it. They glide from one scene to the next. */}
            <div aria-hidden="true" className="nb-tour-fade pointer-events-none absolute inset-0" style={{ background: 'radial-gradient(120% 90% at 50% 50%, transparent 55%, rgba(0,0,0,0.55) 100%), rgba(3, 4, 6, 0.8)', clipPath: `path(evenodd, "M0 0H${vw}V${vh}H0Z${boxPath(hole)}${boxPath(tab || lastTab.current)}")`, transition: homing && !still() ? `${lightMove}, opacity 380ms ease-out ${HOME_MS}ms` : lightMove }} />
            <div aria-hidden="true" className="nb-tour-fade pointer-events-none absolute" style={{ ...at4(hole), borderRadius: hole.round, transition: homing && !still() ? `${lightMove}, opacity 380ms ease-out ${HOME_MS}ms` : lightMove }}>
                {(lit || homing) && <i className="absolute inset-0 rounded-[inherit] shadow-[inset_0_0_0_2px_#39FF14,0_0_34px_2px_rgba(57,255,20,0.45)]" />}
                {lit && arrived && step.click && playing && <i key={i} className="nb-tour-ring absolute -inset-1 rounded-[inherit] border-2 border-neon-green" />}
            </div>
            {tab && <i aria-hidden="true" data-tour-tab className="nb-tour-fade pointer-events-none absolute rounded-full shadow-[inset_0_0_0_2px_#39FF14,0_0_22px_1px_rgba(57,255,20,0.45)]" style={{ ...at4(tab), transition: lightMove }} />}

            {/* A cut: black while the page changes, and behind the opening and closing cards. */}
            <div aria-hidden="true" className="pointer-events-none absolute inset-0 bg-black transition-opacity duration-500" style={{ opacity: cut ? 1 : wrapped && keepBox === null ? 0.86 : 0 }} />

            {/* Letterbox. */}
            <div aria-hidden="true" className="nb-tour-bar absolute inset-x-0 top-0 h-[calc(env(safe-area-inset-top)+1.5rem)] bg-black lg:h-14" style={{ transform: `translate3d(0, ${barTop ? 0 : -110}%, 0)` }} />
            <div aria-hidden="true" className="nb-tour-bar absolute inset-x-0 bottom-0 h-[calc(env(safe-area-inset-bottom)+1.5rem)] bg-black lg:h-14" style={{ transform: `translate3d(0, ${barBottom ? 0 : 110}%, 0)` }} />

            {/* On the other side when the lit thing is in its corner (the bell, your photo). The closing card has its own way out. */}
            {!homing && !wrapped && (
                <button type="button" onClick={end} aria-label="End the tour" className={cn('pointer-events-auto absolute top-[calc(env(safe-area-inset-top)+0.25rem)] z-10 flex h-11 w-11 items-center justify-center rounded-full bg-black/70 text-white ring-1 ring-white/25 lg:top-2', lit && hole.y < 70 && hole.x + hole.w > vw - 76 ? 'left-2 lg:left-5' : 'right-2 lg:right-5')}><X size={18} /></button>
            )}

            {/* The N.'s line. */}
            {(playing || wrapped) && (
                <div className="pointer-events-auto absolute left-0 top-0" style={{ width: bubbleW, transform: `translate3d(${Math.round(spot.x)}px, ${Math.round(spot.y)}px, 0)`, transition: glide && !still() ? `transform ${GLIDE_MS}ms ${EASE}` : 'none' }}>
                    <div
                        ref={bubbleRef}
                        key={wrapped ? 'wrap' : i}
                        role="dialog"
                        aria-label={wrapped ? `${tour.title}: done` : `${tour.title}, scene ${i + 1} of ${total}`}
                        className={cn('rounded-[1.6rem] border-2 border-black bg-[#0d0f14] px-5 text-white shadow-[0_0_0_2px_#fff,0_26px_60px_-18px_rgba(0,0,0,0.9)]', { below: 'pb-4 pt-9', above: 'pb-9 pt-5', right: 'pb-4 pl-10 pt-5', left: 'pb-4 pr-10 pt-5' }[spot.side], gathering ? 'nb-tour-gulp' : (wrapped ? !closing : arrived) ? 'nb-tour-say' : 'invisible')}
                        style={{ transformOrigin: `${Math.round(nb.x - spot.x + N / 2)}px ${Math.round(nb.y - spot.y + N / 2)}px` }}
                    >
                        {wrapped ? (
                            <>
                                <p className="font-mono text-[10.5px] font-bold uppercase tracking-[0.3em] text-zinc-400">{tour.title}</p>
                                <div className="mt-1 flex items-center gap-4">
                                    <h2 className="flex-1 font-heading text-[30px] font-extrabold leading-[1.1] tracking-[-0.03em]">That’s a <Sticker subtle>wrap.</Sticker></h2>
                                    <span aria-hidden="true" className="nb-tour-stamp shrink-0 -rotate-[10deg] rounded-[10px] border-[3px] border-neon-green px-2.5 py-1 font-heading text-[15px] font-extrabold uppercase tracking-[0.08em] text-neon-green">Seen it</span>
                                </div>
                                <p className="mt-2 text-[15px] leading-[1.45] text-zinc-300">{keep?.line || 'You can watch it again any time.'}</p>
                                <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-1">
                                    {next ? <button type="button" onClick={nextFilm} data-tour-next className={GO}>Next: {next.title}<ChevronRight size={16} /></button> : <button type="button" onClick={end} data-tour-next className={GO}>Done</button>}
                                    {next && <button type="button" onClick={end} className={LINK}>That’s enough</button>}
                                </div>
                            </>
                        ) : (
                            <>
                                <p className="flex items-center gap-2 font-mono text-[10.5px] font-bold uppercase tracking-[0.26em] text-zinc-400">
                                    <span>Scene {i + 1} / {total}</span>
                                    <span aria-hidden="true" className="h-px flex-1 bg-white/15"><i className="block h-px bg-neon-green transition-[width] duration-500" style={{ width: `${((i + 1) / total) * 100}%` }} /></span>
                                </p>
                                <div aria-live="polite" onClick={sayAll}>
                                    <h2 className="mt-2 font-heading text-[25px] font-extrabold leading-[1.14] tracking-[-0.03em] [word-spacing:0.06em] text-balance lg:text-[28px]"><Sentence text={step.title} /></h2>
                                    {/* The whole line holds its place, so the bubble doesn't grow as it's said. */}
                                    <p className="relative mt-1.5 text-[15.5px] leading-[1.45] text-zinc-300">
                                        <span className="invisible">{step.body}</span>
                                        <span className="absolute inset-0">{said}{speaking && <i className="ml-0.5 inline-block h-[1em] w-[2px] translate-y-[2px] bg-neon-green" />}</span>
                                    </p>
                                    {!box && step.target && step.missing && <p className="mt-1.5 text-[14px] leading-[1.4] text-zinc-400">{step.missing}</p>}
                                </div>
                                <div className="mt-3.5 flex flex-wrap items-center gap-x-5 gap-y-1">
                                    {step.click && box
                                        ? <p className="flex min-h-11 items-center gap-2 font-mono text-[11px] font-bold uppercase tracking-[0.2em] text-neon-green"><i className="nb-tour-blink h-2 w-2 rounded-full bg-neon-green" />Your turn: tap it</p>
                                        : <button type="button" onClick={goNext} data-tour-next className={GO}>{last ? 'Finish' : 'Next'}<ChevronRight size={16} /></button>}
                                    {step.click && box && <button type="button" onClick={goNext} data-tour-next className={LINK}>{step.go || 'Do it for me'}</button>}
                                    {i > 0 && <button type="button" onClick={goBack} className={LINK}>Back</button>}
                                </div>
                            </>
                        )}
                    </div>
                </div>
            )}

            {/* The N. winding up on its button: two rings go out from under it as it lets go. */}
            {phase === 'launch' && [0.3, 0.46].map(wait => (
                <i key={wait} aria-hidden="true" className="nb-tour-wave pointer-events-none absolute rounded-full border-2 border-neon-green" style={{ left: home.x, top: home.y, width: home.size, height: home.size, animationDelay: `${wait}s` }} />
            ))}
            {/* And one as it docks again. */}
            {homing && [0, 0.15].map(after => (
                <i key={after} aria-hidden="true" className="nb-tour-wave pointer-events-none absolute rounded-full border-2 border-neon-green" style={{ left: home.x, top: home.y, width: home.size, height: home.size, animationDelay: `${(HOME_MS - 30) / 1000 + after}s` }} />
            ))}

            {/* What the N. leaves in the air behind it: each a little later than the last, so they only show in flight. */}
            {!still() && TRAIL.map(([behind, size, solid]) => (
                <Flyer key={behind} x={nb.x} y={nb.y} fly={fly} behind={behind} arc={homing ? arc : 0}>
                    <span className="block rounded-full" style={{ width: N, height: N, background: 'radial-gradient(circle, rgba(57,255,20,0.95) 0%, rgba(57,255,20,0.4) 42%, rgba(57,255,20,0) 70%)', opacity: !docked && (aloft || phase === 'home') ? solid : 0, transform: `scale(${size * nb.scale})`, transition: fly ? `transform ${FLY_MS}ms ${EASE} ${behind}ms` : 'none' }} />
                </Flyer>
            ))}

            {/* The N. */}
            <Flyer x={nb.x} y={nb.y} fly={fly} arc={homing ? arc : 0}>
                <div ref={flyerRef} style={{ width: N, height: N, opacity: docked ? 0 : 1, transform: `scale(${nb.scale}) rotate(${turns * 360}deg)`, transition: fly ? `transform ${homing ? HOME_MS : FLY_MS}ms ${EASE}` : 'none' }}>
                    <div className={cn('h-full w-full', phase === 'launch' ? 'nb-tour-charge' : gathering && !homing ? 'nb-tour-swell' : homing && (home.button ? 'nb-tour-dock' : 'nb-tour-vanish'))} style={homing ? { animationDelay: `${HOME_MS - 20}ms` } : undefined}>
                        <Newbi talking={speaking} landed={arrived && playing ? i : null} />
                    </div>
                </div>
            </Flyer>
        </div>,
        document.body
    );
};

const TourLayer = ({ tours, toPath = (p) => p, fromPath = (p) => p, nextOf, keepsIn = () => () => true, keep, acts }) => {
    const at = useTour();
    const tour = at ? tours[at.id] : null;
    if (!tour) return null;
    const next = nextOf ? nextOf(tour.id) : tour.next;
    return <Run key={tour.id} tour={tour} at={at} next={next ? tours[next] : null} toPath={toPath} fromPath={fromPath} keeps={keepsIn(tour)} keep={keep} acts={acts} />;
};

export default TourLayer;

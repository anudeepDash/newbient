import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useLocation, useNavigate } from 'react-router-dom';
import X from '../icons/x';
import ChevronRight from '../icons/chevron-right';
import Sticker from '../components/brand/Sticker';
import { cn } from '../lib/utils';
import { findTarget, homeSpot, isPinned } from './find';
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

const PAD = 8;
const N = 52; // the N. while it travels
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
const clamp = (n, lo, hi) => Math.min(Math.max(n, lo), Math.max(lo, hi));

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

/* Scrolls so the thing is clear of the bars and of where the N. will talk. */
const bring = (el) => {
    const side = el.getBoundingClientRect();
    if (side.left < 8 || side.right > window.innerWidth - 8) el.scrollIntoView({ block: 'nearest', inline: 'center', behavior: 'auto' });
    const box = el.getBoundingClientRect();
    const smooth = still() ? 'auto' : 'smooth';
    if (isPinned(el)) {
        // In a bar there's nothing to scroll; in a sheet, scroll the sheet when it's out of sight.
        // Something taller than there's room for starts at its top.
        const tall = box.height > window.innerHeight * 0.45;
        if (box.top < 64 || box.bottom > window.innerHeight - 64) {
            const was = el.style.scrollMarginTop;
            if (tall) el.style.scrollMarginTop = '76px';
            el.scrollIntoView({ block: tall ? 'start' : 'center', behavior: smooth });
            if (tall) setTimeout(() => { el.style.scrollMarginTop = was; }, 900);
        }
        return;
    }
    const top = 96;
    const bottom = window.innerHeight - 280;
    if (box.top >= top && box.bottom <= bottom) return;
    const before = el.style.scrollMarginTop;
    el.style.scrollMarginTop = '108px';
    el.scrollIntoView({ block: box.height > Math.min(260, bottom - top) ? 'start' : 'center', behavior: smooth });
    setTimeout(() => { el.style.scrollMarginTop = before; }, 900);
};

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
    const [box, setBox] = useState(null); // where the target is: { x, y, w, h, round }
    const [arrived, setArrived] = useState(false); // the N. has landed and may speak
    const [cut, setCut] = useState(false); // black, while the page changes under it
    const [glide, setGlide] = useState(true);
    const [aloft, setAloft] = useState(false); // the N. has left its button
    const [turns, setTurns] = useState(0); // one turn for every flight
    const [arc, setArc] = useState(0);
    const [gathering, setGathering] = useState(false); // the N. pulling its bubble in, about to go home
    const [keepBox, setKeepBox] = useState(null); // where the tours are kept, lit at the end
    const [spot, setSpot] = useState(null); // where the bubble sits: { x, y, below }
    // Where the N. lives, looked up again when it's needed: the button is redrawn as pages change.
    const [home, setHome] = useState(homeSpot);
    const targetRef = useRef(null);
    const bubbleRef = useRef(null);
    const flyerRef = useRef(null);
    const insideRef = useRef(false);
    const fresh = useRef(true); // the page may still be loading round the first scene
    const live = useRef({});
    const playing = phase === 'play';
    live.current = { step, at, i, playing, here: fromPath(location.pathname) };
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

    // Find the scene's target and follow it as the page moves.
    useEffect(() => {
        if (at.i >= total) return undefined;
        let alive = true;
        let frame = 0;
        let n = 0;
        let el = null;
        let brought = false;
        let landed = false;
        const began = performance.now();
        // How long a part may take to turn up: a page to load, a sheet to open, or it's there already.
        const first = live.current.step;
        const patience = first.act ? 3600 : (first.path != null && live.current.here !== first.path) || fresh.current ? 2800 : first.inside ? 1500 : 700;
        fresh.current = false;
        targetRef.current = null;
        setArrived(false);
        setGlide(true);
        // The N. takes off for this scene (only once the film is playing), and may speak when it lands.
        const land = () => {
            if (landed || !live.current.playing) return;
            landed = true;
            setGlide(true);
            setAloft(true);
            setTurns(t => t + 1);
            // It speaks as it touches down; the flight is let finish before things stop gliding.
            setTimeout(() => { if (alive) setArrived(true); }, still() ? 0 : FLY_MS - 150);
            setTimeout(() => { if (alive) setGlide(false); }, still() ? 0 : FLY_MS + 40);
        };
        const tick = () => {
            if (!alive) return;
            const { step: now, at: from } = live.current;
            if (n % 10 === 0 || (el && !el.isConnected)) {
                // Not until we're on its page: the last one may have something that looks the same.
                const arrivedAt = now.path == null || live.current.here === now.path || performance.now() - began > 1500;
                const found = arrivedAt ? findTarget(now.target) : null;
                if (found !== el) { el = found; targetRef.current = el; brought = false; }
            }
            n += 1;
            const waited = performance.now() - began;
            if (el) {
                // A moment for the page to settle (a route change, a sheet sliding up) before moving to it.
                if (!brought && waited > 260) { brought = true; bring(el); }
                const r = el.getBoundingClientRect();
                if (now.home) setHome(h => (Math.abs(h.x - r.left) < 0.5 && Math.abs(h.y - r.top) < 0.5 ? h : homeSpot()));
                const round = Math.min(28, (parseFloat(window.getComputedStyle(el).borderTopLeftRadius) || 10) + PAD);
                if (waited > 260) {
                    setBox(b => (b && Math.abs(b.x - r.left) < 0.5 && Math.abs(b.y - r.top) < 0.5 && Math.abs(b.w - r.width) < 0.5 && Math.abs(b.h - r.height) < 0.5 ? b : { x: r.left, y: r.top, w: r.width, h: r.height, round }));
                    setCut(false);
                    land();
                }
            } else {
                if (waited > 200) setBox(b => (b ? null : b));
                if (!now.target) { if (waited > 300) { setCut(false); land(); } }
                else if (waited > patience) {
                    // Not on this page for this person: pass it over the way they were going, or say so.
                    if (now.optional) { stepTour(from.dir < 0 && live.current.i > 0 ? -1 : 1); return; }
                    setCut(false);
                    land();
                }
            }
            frame = requestAnimationFrame(tick);
        };
        frame = requestAnimationFrame(tick);
        return () => { alive = false; cancelAnimationFrame(frame); };
    }, [tour.id, i, at.i, total]);

    // The end: light up where the tours are kept, so the last thing they see is where to find this again.
    useEffect(() => {
        if (!wrapped || !keep?.target) return undefined;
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
        if (last) { markTourSeen(tour.id); setBox(null); setGlide(true); setTurns(t => t + 1); setPhase('wrap'); } else stepTour(1);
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
    const atHome = Boolean(playing && step.home && box);
    // At home, room for the "Ask" bubble on the button's shoulder too.
    const spotBox = playing ? (atHome ? { x: box.x - 24, y: box.y - 16, w: box.w + 24, h: box.h + 16, round: 30 } : box) : wrapped ? keepBox : null;
    const lit = Boolean(spotBox);

    // The lit area: the target with a little room, kept on screen. With no target it closes to nothing, mid-screen.
    const hole = lit ? (() => {
        const x = clamp(spotBox.x - PAD, 4, vw - 12);
        const y = clamp(spotBox.y - PAD, 4, vh - 12);
        // Of something that runs off the screen, the top: the N. talks under it.
        if (spotBox.h > vh * 0.62) return { x, y, w: Math.max(0, Math.min(spotBox.x + spotBox.w + PAD, vw - 4) - x), h: Math.min(vh * 0.46, spotBox.y + spotBox.h + PAD - y), round: spotBox.round };
        return { x, y, w: Math.max(0, Math.min(spotBox.x + spotBox.w + PAD, vw - 4) - x), h: Math.max(0, Math.min(spotBox.y + spotBox.h + PAD, vh - 4) - y), round: spotBox.round };
    // Going home, the light closes to a circle round the button, and the N. drops into it.
    })() : homing ? { x: home.x - 6, y: home.y - 6, w: home.size + 12, h: home.size + 12, round: home.size }
    // Until the N. has left its button the light is shut there, so it opens out from the button as the N. goes.
        : aloft ? { x: vw / 2, y: vh * 0.42, w: 0, h: 0, round: 0 } : { x: home.x + home.size / 2, y: home.y + home.size / 2, w: 0, h: 0, round: 0 };

    // Where the N. lands and talks from: under the lit thing when there's room, else over it.
    const bubbleW = Math.min(vw - 24, 430);
    useLayoutEffect(() => {
        const bubbleH = bubbleRef.current?.offsetHeight || 210;
        const need = bubbleH + N * 0.55 + 18;
        let to;
        if (!lit) to = { x: (vw - bubbleW) / 2, y: clamp(vh * 0.42 - bubbleH / 2, 70, vh - bubbleH - 40), below: true };
        else {
            const x = clamp(hole.x + Math.min(hole.w / 2, 60) - 40, 12, vw - bubbleW - 12);
            if (vh - (hole.y + hole.h) >= need + 24) to = { x, y: hole.y + hole.h + N * 0.55 + 8, below: true };
            else if (hole.y >= need + 24) to = { x, y: hole.y - N * 0.55 - 8 - bubbleH, below: false };
            // A thing that fills the screen: talk from its lower edge.
            else to = { x, y: vh - bubbleH - 34, below: true };
        }
        setSpot(p => (p && Math.abs(p.x - to.x) < 0.5 && Math.abs(p.y - to.y) < 0.5 && p.below === to.below ? p : to));
    }, [lit, hole.x, hole.y, hole.w, hole.h, vw, vh, bubbleW, arrived, i, phase]);

    // The N. rides on the bubble's corner, the one nearest the lit thing. Until it takes off, and once it
    // heads home, it's on its button (measured from its middle, so it can turn and swell in place).
    const away = phase === 'launch' || phase === 'home';
    const grounded = away || !aloft || !spot || atHome;
    const homeAt = { x: home.x + (home.size - N) / 2, y: home.y + (home.size - N) / 2, scale: home.size / N };
    // It sits on the bubble's edge right by the lit thing, so on a row of tabs it moves from one to the next.
    const nb = grounded
        ? homeAt
        : { x: lit ? clamp(hole.x + hole.w / 2 - N / 2, spot.x + 10, spot.x + bubbleW - N - 10) : spot.x + 14, y: spot.below ? spot.y - N * 0.55 : spot.y + (bubbleRef.current?.offsetHeight || 210) - N * 0.45, scale: 1 };
    const fly = (glide || away) && !still();

    const [said, speaking, sayAll] = useSpoken(step.body, arrived && playing);
    const move = glide && !still() ? `transform ${GLIDE_MS}ms ${EASE}, width ${GLIDE_MS}ms ${EASE}, height ${GLIDE_MS}ms ${EASE}, border-radius ${GLIDE_MS}ms ${EASE}` : 'none';
    // The letterbox steps aside for a thing that sits under it (a top bar, the tabs).
    const barTop = phase !== 'home' && !(lit && hole.y < 40);
    const barBottom = phase !== 'home' && !(lit && hole.y + hole.h > vh - 40);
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

            {/* The dark, with the lit thing cut out of it. It glides from one to the next. */}
            <div aria-hidden="true" className="nb-tour-fade pointer-events-none absolute left-0 top-0" style={{ transform: `translate3d(${hole.x}px, ${hole.y}px, 0)`, width: hole.w, height: hole.h, borderRadius: hole.round, boxShadow: '0 0 0 200vmax rgba(3, 4, 6, 0.8)', transition: homing && !still() ? `${move}, opacity 380ms ease-out ${HOME_MS}ms` : move }}>
                {(lit || homing) && <i className="absolute inset-0 rounded-[inherit] shadow-[inset_0_0_0_2px_#39FF14,0_0_34px_2px_rgba(57,255,20,0.45)]" />}
                {lit && arrived && step.click && <i key={i} className="nb-tour-ring absolute -inset-1 rounded-[inherit] border-2 border-neon-green" />}
            </div>
            <div aria-hidden="true" className="nb-tour-fade pointer-events-none absolute inset-0" style={{ background: 'radial-gradient(120% 90% at 50% 50%, transparent 55%, rgba(0,0,0,0.55) 100%)' }} />

            {/* A cut: black while the page changes, and behind the opening and closing cards. */}
            <div aria-hidden="true" className="pointer-events-none absolute inset-0 bg-black transition-opacity duration-500" style={{ opacity: cut ? 1 : wrapped && !keepBox ? 0.86 : 0 }} />

            {/* Letterbox. */}
            <div aria-hidden="true" className="nb-tour-bar absolute inset-x-0 top-0 h-[calc(env(safe-area-inset-top)+1.5rem)] bg-black lg:h-14" style={{ transform: `translate3d(0, ${barTop ? 0 : -110}%, 0)` }} />
            <div aria-hidden="true" className="nb-tour-bar absolute inset-x-0 bottom-0 h-[calc(env(safe-area-inset-bottom)+1.5rem)] bg-black lg:h-14" style={{ transform: `translate3d(0, ${barBottom ? 0 : 110}%, 0)` }} />

            {/* On the other side when the lit thing is in its corner (the bell, your photo). The closing card has its own way out. */}
            {!homing && !wrapped && (
                <button type="button" onClick={end} aria-label="End the tour" className={cn('pointer-events-auto absolute top-[calc(env(safe-area-inset-top)+0.25rem)] z-10 flex h-11 w-11 items-center justify-center rounded-full bg-black/70 text-white ring-1 ring-white/25 lg:top-2', lit && hole.y < 70 && hole.x + hole.w > vw - 76 ? 'left-2 lg:left-5' : 'right-2 lg:right-5')}><X size={18} /></button>
            )}

            {/* The N.'s line. */}
            {(playing || wrapped) && spot && (
                <div className="pointer-events-auto absolute left-0 top-0" style={{ width: bubbleW, transform: `translate3d(${Math.round(spot.x)}px, ${Math.round(spot.y)}px, 0)`, transition: glide && !still() ? `transform ${GLIDE_MS}ms ${EASE}` : 'none' }}>
                    <div
                        ref={bubbleRef}
                        key={wrapped ? 'wrap' : i}
                        role="dialog"
                        aria-label={wrapped ? `${tour.title}: done` : `${tour.title}, scene ${i + 1} of ${total}`}
                        className={cn('rounded-[1.6rem] border-2 border-black bg-[#0d0f14] px-5 text-white shadow-[0_0_0_2px_#fff,0_26px_60px_-18px_rgba(0,0,0,0.9)]', spot.below ? 'pb-4 pt-9' : 'pb-9 pt-5', gathering ? 'nb-tour-gulp' : arrived || wrapped ? 'nb-tour-say' : 'invisible')}
                        style={{ transformOrigin: `${Math.round(nb.x - spot.x + N / 2)}px ${spot.below ? '0' : '100%'}` }}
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

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { format } from 'date-fns';
import ChevronLeft from '../../icons/chevron-left';
import ChevronRight from '../../icons/chevron-right';
import { Card } from '../../components/app';
import { cn } from '../../lib/utils';
import { useT } from '../../i18n';
import { KIND_ONE } from './exploreParts';

/*
 * The top of Explore: what's on as a neat stack of poster cards.
 *
 * The card in front is whole; the next two show as a strip of their poster
 * above it, so it reads as a stack at a glance. Drag the front card sideways
 * and let go to send it to the back; the next one comes forward. Tap it to
 * open it. The arrows and the arrow keys do the same. The next card comes
 * forward the moment the front one is let go, so quick swipes keep up. With a mouse the front
 * card leans a little towards the pointer, with a soft glare.
 *
 * Left alone, the front card glides to the back every few seconds and the next
 * comes forward. It waits while a mouse or the keyboard is on the deck, and the
 * first touch, drag, arrow or pick from the list stops it for good: from then
 * on the deck is theirs. One small nudge at the start shows the card can be
 * dragged. None of this happens for people who ask for reduced motion.
 * On desktop the words sit beside the deck with a numbered list of what's in
 * it.
 *
 * Each card is the app's standard Card (components/app/Card) in its short form,
 * from item.card, so a show looks the same here as on Home. The deck stays short on
 * purpose: the filters and the first posters under it must show without scrolling,
 * or people take the deck for the whole page (owner, 2026-12-31). On phones it has
 * dots only, since a swipe does the arrows' job.
 *
 * On desktop a card on its way out fades away before it reaches the words beside
 * the deck (.nb-deck-window).
 *
 * How it moves is in src/index.css (.nb-deck…): a card's place in the stack is
 * CSS variables set here from its depth, and the drag adds two more straight
 * on the element, so React never re-renders while a finger moves.
 */

const AUTO_MS = 4500;
// How long a card takes to leave: thrown by someone, or gliding off by itself. The same times are in index.css.
const FLING_MS = 300;
const GLIDE_MS = 560;
const LAND_MS = 200;
const FLING_PX = 48;
const FLING_SPEED = 0.3; // px per ms

// Where a card sits by how deep it is: each one back is a little smaller and shows a strip above the one in front.
const POSES = [
    { y: '0px', s: 1 },
    { y: 'calc(-3.5% - 8px)', s: 0.93 },
    { y: 'calc(-7% - 14px)', s: 0.86 },
];
const BURIED = { y: 'calc(-9% - 16px)', s: 0.82 };

const pose = ({ depth, gone, entering }) => {
    const off = (gone?.dir && gone) || entering;
    if (off) return { '--x': `${off.dir * 560}px`, '--y': '0px', '--r': `${off.dir * 8}deg`, '--s': 1, opacity: 0 };
    const p = POSES[depth] || BURIED;
    return { '--x': '0px', '--y': p.y, '--r': '0deg', '--s': p.s, opacity: depth < POSES.length ? 1 : 0 };
};

const DeckCard = React.forwardRef(({ item, depth, gone, entering, hint, handlers }, ref) => {
    // gone: { dir } while it flies off, { landing } while it fades in at the back. front: lit like the front card
    // (also while it flies off); top: the one a finger can take.
    const leaving = Boolean(gone?.dir);
    const front = leaving || (depth === 0 && !entering);
    const top = depth === 0 && !entering && !gone;
    // Drawn once: a swipe only moves the card, so what's on it isn't worked out again mid-swipe.
    const face = useMemo(() => <Card wholeImage compact {...item.card} className="nb-deck-face shadow-[0_26px_50px_-28px_rgba(0,0,0,0.7)]" />, [item.card]);
    return (
        <div
            ref={ref}
            className="nb-deck-card"
            style={{ ...pose({ depth, gone, entering }), zIndex: entering || leaving ? 40 : 30 - depth }}
            data-leaving={leaving ? (gone.glide ? 'glide' : '') : undefined}
            data-landing={gone?.landing ? '' : undefined}
            data-snap={entering ? '' : undefined}
            aria-hidden={top ? undefined : 'true'}
            inert={!top}
            {...(top ? handlers : null)}
        >
            <div className={cn('nb-deck-tilt relative', top && hint && 'nb-deck-nudge')}>
                {/* The app's own card, the same as on Home and Creator. Solid here, so the cards behind don't show through it. */}
                {face}
                {/* The front card catches the light under a mouse; the ones behind sit in its shadow. */}
                <span aria-hidden="true" className={cn('pointer-events-none absolute inset-0 rounded-[1.75rem]', front ? 'nb-deck-glare' : 'bg-black/30')} />
            </div>
        </div>
    );
});
DeckCard.displayName = 'DeckCard';

/* The colour of the poster in front, as a soft glow behind the deck. */
const Glow = ({ color }) => (color ? (
    <div
        aria-hidden="true"
        className="pointer-events-none absolute -inset-x-6 -top-24 bottom-0 -z-10 opacity-40 dark:opacity-50"
        style={{ background: `radial-gradient(60% 55% at 60% 55%, ${color}, transparent 75%)` }}
    />
) : null);

const RoundButton = ({ icon: Icon, label, onClick }) => (
    <button
        type="button"
        aria-label={label}
        onClick={onClick}
        style={{ WebkitTapHighlightColor: 'transparent' }}
        className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-white/70 text-gray-800 ring-1 ring-inset ring-black/[0.08] transition-[transform,background-color] active:scale-90 hover:bg-white dark:bg-white/[0.07] dark:text-zinc-100 dark:ring-white/[0.12] dark:hover:bg-white/[0.14]"
    >
        <Icon size={18} />
    </button>
);

const two = (n) => String(n).padStart(2, '0');

/* index: show the numbered list beside the deck on desktop (left out when the page lists the same few things right below). */
const PosterDeck = ({ items, header, index = true }) => {
    const t = useT();
    const count = items.length;
    const [active, setActive] = useState(0);
    // By key, the cards on their way to the back: { dir, glide }, then { landing }. More than one when someone swipes fast.
    const [gone, setGone] = useState({});
    const [entering, setEntering] = useState(null); // { key, dir }: the card coming back
    // The one small nudge, until someone moves a card.
    const [hint, setHint] = useState(true);
    const rootRef = useRef(null);
    const theirs = useRef(false); // someone has taken over, so it no longer moves by itself
    const activeRef = useRef(0);
    const busy = useRef(false);
    const flying = useRef(new Set());
    const timers = useRef(new Set());
    const drag = useRef(null);
    const dragged = useRef(false);
    const cardEls = useRef({});

    const at = count ? Math.min(active, count - 1) : 0;
    useEffect(() => { activeRef.current = at; }, [at]);
    const current = items[at];

    /*
     * Send the front card off to one side. The next one comes forward at the same
     * moment, so a fast run of swipes never waits for a card to finish leaving.
     */
    const fling = useCallback((dir, glide = false) => {
        if (busy.current || count < 2) return;
        const from = activeRef.current;
        const key = items[from]?.key;
        if (!key || flying.current.has(key)) return;
        flying.current.add(key);
        activeRef.current = (from + 1) % count;
        setHint(false);
        setActive(activeRef.current);
        setGone(g => ({ ...g, [key]: { dir, glide } }));
        const later = (fn, ms) => { const id = setTimeout(() => { timers.current.delete(id); fn(); }, ms); timers.current.add(id); };
        later(() => {
            const el = cardEls.current[key];
            el?.style.removeProperty('--dx');
            el?.style.removeProperty('--dr');
            flying.current.delete(key);
            setGone(g => ({ ...g, [key]: { landing: true } }));
            // Thrown again before it settled: that flight clears it instead.
            later(() => setGone(g => { if (!g[key]?.landing) return g; const rest = { ...g }; delete rest[key]; return rest; }), LAND_MS);
        }, glide ? GLIDE_MS : FLING_MS);
    }, [items, count]);
    useEffect(() => { const ids = timers.current; return () => { ids.forEach(clearTimeout); ids.clear(); }; }, []);

    // By itself, slowly, while the deck is on screen and nobody is on it.
    useEffect(() => {
        if (count < 2 || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return undefined;
        const id = setInterval(() => {
            const root = rootRef.current;
            if (!root || theirs.current || document.hidden || root.matches(':hover') || root.contains(document.activeElement)) return;
            const box = root.getBoundingClientRect();
            if (box.bottom < 200 || box.top > window.innerHeight - 200 || document.querySelector('[role="dialog"]')) return;
            fling(-1, true);
        }, AUTO_MS);
        return () => clearInterval(id);
    }, [count, fling]);

    /* Bring the last card back in from the left. */
    const back = useCallback(() => {
        if (busy.current || count < 2) return;
        setHint(false);
        const index = (activeRef.current - 1 + count) % count;
        if (flying.current.has(items[index].key)) return;
        busy.current = true;
        setEntering({ key: items[index].key, dir: -1 });
        requestAnimationFrame(() => requestAnimationFrame(() => {
            setActive(index);
            setEntering(null);
            busy.current = false;
        }));
    }, [items, count]);

    /* Under a mouse, the front card leans towards the pointer and a soft glare follows it. */
    const lean = (el, e) => {
        const box = el.getBoundingClientRect();
        const px = Math.min(1, Math.max(0, (e.clientX - box.left) / box.width));
        const py = Math.min(1, Math.max(0, (e.clientY - box.top) / box.height));
        el.style.setProperty('--mx', `${(px * 100).toFixed(1)}%`);
        el.style.setProperty('--my', `${(py * 100).toFixed(1)}%`);
        el.style.setProperty('--ry', `${((px - 0.5) * 7).toFixed(2)}deg`);
        el.style.setProperty('--rx', `${((0.5 - py) * 5).toFixed(2)}deg`);
        el.setAttribute('data-live', '');
    };
    const settle = (el) => {
        ['--mx', '--my', '--rx', '--ry'].forEach(v => el.style.removeProperty(v));
        el.removeAttribute('data-live');
    };

    const handlers = {
        onPointerDown: (e) => {
            if (e.button > 0) return;
            drag.current = { id: e.pointerId, x0: e.clientX, y0: e.clientY, lastX: e.clientX, lastT: e.timeStamp, speed: 0, dx: 0, on: false };
        },
        onPointerMove: (e) => {
            const el = e.currentTarget;
            const d = drag.current;
            if (d && d.id === e.pointerId && count > 1 && !busy.current) {
                const dx = e.clientX - d.x0;
                // Sideways means the card; up and down stays the page's scroll.
                if (!d.on && Math.abs(dx) > 8 && Math.abs(dx) > Math.abs(e.clientY - d.y0)) {
                    d.on = true;
                    try { el.setPointerCapture(e.pointerId); } catch { /* the pointer is already gone */ }
                    el.setAttribute('data-dragging', '');
                    settle(el);
                }
                if (d.on) {
                    d.speed = (e.clientX - d.lastX) / Math.max(1, e.timeStamp - d.lastT);
                    d.lastX = e.clientX;
                    d.lastT = e.timeStamp;
                    d.dx = dx;
                    el.style.setProperty('--dx', `${dx.toFixed(1)}px`);
                    el.style.setProperty('--dr', `${(dx * 0.02).toFixed(2)}deg`);
                }
            }
            if (e.pointerType === 'mouse' && !d?.on) lean(el, e);
        },
        onPointerUp: (e) => {
            const el = e.currentTarget;
            const d = drag.current;
            drag.current = null;
            el.removeAttribute('data-dragging');
            if (d?.on) {
                // A drag is not a tap: the click that follows must not open the card.
                dragged.current = true;
                setTimeout(() => { dragged.current = false; }, 80);
                if (Math.abs(d.dx) > FLING_PX || Math.abs(d.speed) > FLING_SPEED) fling(d.dx < 0 ? -1 : 1);
                else { el.style.removeProperty('--dx'); el.style.removeProperty('--dr'); }
            }
        },
        onPointerCancel: (e) => {
            const el = e.currentTarget;
            drag.current = null;
            el.removeAttribute('data-dragging');
            el.style.removeProperty('--dx');
            el.style.removeProperty('--dr');
            settle(el);
        },
        onPointerLeave: (e) => { if (!drag.current?.on) settle(e.currentTarget); },
        onClickCapture: (e) => { if (dragged.current) { e.preventDefault(); e.stopPropagation(); } },
        onDragStart: (e) => e.preventDefault(),
    };

    if (!count) return header || null;

    const next = () => fling(-1);
    const onKeyDown = (e) => {
        theirs.current = true;
        if (e.key === 'ArrowRight') { e.preventDefault(); next(); }
        if (e.key === 'ArrowLeft') { e.preventDefault(); back(); }
    };

    const dots = (
            <div className="flex items-center gap-1.5" aria-hidden="true">
                {items.map((item, i) => (
                    <span key={item.key} className={cn('h-1.5 rounded-full transition-all duration-300', i === at ? 'w-7 bg-emerald-600 dark:bg-neon-green' : 'w-1.5 bg-black/20 dark:bg-white/25')} />
                ))}
            </div>
    );
    const controls = (
        <>
            <RoundButton icon={ChevronLeft} label={t('Previous')} onClick={back} />
            {/* Beside the numbered list, the dots would say the same thing twice. */}
            {!index && dots}
            <RoundButton icon={ChevronRight} label={t('Next')} onClick={next} />
        </>
    );

    return (
        <section
            ref={rootRef}
            onPointerDownCapture={() => { theirs.current = true; }}
            aria-label={t('Featured')}
            aria-roledescription="carousel"
            onKeyDown={onKeyDown}
            // A card on its way out goes past the edge of the page; clip it there without clipping the glow above and below.
            className="relative -mx-4 overflow-x-clip px-4 sm:-mx-6 sm:px-6 lg:-mx-8 lg:px-8"
        >
            <Glow color={current?.ambientColor} />
            <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_25rem] lg:items-center lg:gap-16">
                {/* The words; on desktop also what's in the deck, by number. */}
                <div className="relative z-20">
                    <div className="lg:flex lg:max-w-xl lg:items-end lg:justify-between lg:gap-6">
                        <div className="min-w-0">{header}</div>
                        {count > 1 && <div className="hidden shrink-0 items-center gap-3 lg:flex">{controls}</div>}
                    </div>
                    {index && count > 1 && (
                        <ol className="mt-6 hidden max-w-xl lg:block">
                            {items.map((item, i) => (
                                <li key={item.key} className="border-t border-black/[0.07] last:border-b dark:border-white/[0.08]">
                                    <button
                                        type="button"
                                        onClick={() => { if (!busy.current) { setHint(false); setActive(i); } }}
                                        aria-current={i === at ? 'true' : undefined}
                                        className={cn(
                                            'group flex w-full items-baseline gap-4 py-2 text-left transition-colors',
                                            i === at ? 'text-gray-900 dark:text-white' : 'text-gray-600 hover:text-gray-900 dark:text-zinc-400 dark:hover:text-zinc-200'
                                        )}
                                    >
                                        <span className={cn('font-mono text-[11px] font-bold tracking-[0.12em]', i === at && 'text-emerald-700 dark:text-neon-green')}>{two(i + 1)}</span>
                                        <span className={cn('min-w-0 flex-1 truncate font-heading text-[17px] font-extrabold tracking-[-0.02em] transition-transform duration-300', i === at && 'translate-x-1.5')}>{item.title}</span>
                                        <span className="shrink-0 font-mono text-[11px] font-bold uppercase tracking-[0.12em]">{item.when ? format(item.when, 'EEE d MMM') : t(KIND_ONE[item.kind] || 'Open')}</span>
                                    </button>
                                </li>
                            ))}
                        </ol>
                    )}
                </div>

                {/* The deck; the room above it is for the strips of the cards behind. */}
                <div className={cn('relative mt-3 lg:mt-0', count > 2 ? 'pt-5' : count > 1 && 'pt-3')}>
                    <div className="nb-deck-window relative z-10">
                    <div className="nb-deck relative mx-auto w-full max-w-[26rem]">
                        {items.map((item, i) => (
                            <DeckCard
                                key={item.key}
                                ref={(el) => { if (el) cardEls.current[item.key] = el; else delete cardEls.current[item.key]; }}
                                item={item}
                                depth={(i - at + count) % count}
                                gone={gone[item.key]}
                                entering={entering?.key === item.key ? entering : null}
                                hint={hint && count > 1}
                                handlers={handlers}
                            />
                        ))}
                    </div>
                    </div>
                    {count > 1 && <div className="relative mt-3.5 flex items-center justify-center lg:hidden">{dots}<button type="button" onClick={next} className="sr-only">{t('Next')}</button></div>}
                </div>
            </div>
        </section>
    );
};

export default PosterDeck;

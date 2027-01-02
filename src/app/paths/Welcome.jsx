import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';
import Check from '../../icons/check';
import Sticker from '../../components/brand/Sticker';
import { Button } from '../../components/app';
import { cn } from '../../lib/utils';
import { useT } from '../../i18n';
import { useCapability } from '../../lib/store/appStore';
import town from '../../assets/landing/stage/8.webp';
import townAtNight from '../../assets/landing/stage/encore.webp';
import logo from '../../assets/logo/newbi-logo.svg';
import { choiceCards, PATHS, flyToTab, markPathsSeen, pickPath } from './paths';
import { markNew, offerTour } from '../../tour/store';

/*
 * The first time someone opens Home: a short film over the whole screen, staged on the 3D
 * town from newbi.live/what-we-do.
 *
 *   hello    out of black: "Welcome to" in big letters, one at a time, the logo comes into focus with a
 *            glow behind it, black bars part on the town at night (phone torches lit, stage
 *            lights sweeping), and a light passes over the letters. Then you fly through it.
 *   shows    the lights flash on and the camera is at the stage
 *   creator  it travels to the creators        (one sentence each, word by word,
 *   campus   and to the college                 the green word stamped on last)
 *   pick     it pulls back over the whole town and the lights go out again, torches lit, as
 *            it began: "What brings you here?" Three plain cards. Shows is the wide one and is already ticked,
 *            so someone who only wants a night out sees themselves and taps "Let's go"
 *            (owner, 2027-01-02: with only creator and student to pick from, "normal people
 *            will still confuse ... they will leave there"). Creator and student sit side by
 *            side under it. The part of town they add lights up; on "Let's go" the camera
 *            dives in as the film lifts and what they added drops into the tab bar.
 *
 * A tap moves on, Skip goes straight to the choice, and it plays once for a person: this
 * phone remembers (paths.js `seen`) and so does their account (useWelcome.js). One picture under one camera; what moves is a transform or an
 * opacity (index.css nb-welcome-*), and reduced motion gets still scenes.
 *
 *   campus  whether Campus can be seen at all (launch.js): without it, no campus scene or sticker
 */

// Where the camera looks in the picture (0 to 1 across and down), how close, and its tilt.
const SCENES = [
    { id: 'hello', ms: 5200, night: true, cam: { x: 0.69, y: 0.5, z: 1.95, r: -2 } },
    { id: 'shows', ms: 4400, cam: { x: 0.7, y: 0.6, z: 1.9, r: 0 }, title: 'Concerts, festivals and', word: 'guestlists.', line: 'Book it here. Your QR pass gets you in.' },
    { id: 'creator', ms: 4400, cam: { x: 0.26, y: 0.66, z: 1.95, r: 1.5 }, title: 'Creators post and', word: 'get paid.', line: 'Passes, products and paid work from brands and shows.' },
    { id: 'campus', ms: 4400, cam: { x: 0.7, y: 0.27, z: 2, r: -1.2 }, title: 'Students', word: 'pay less.', line: 'Student prices, tasks that earn points, and certificates.' },
    { id: 'pick', night: true, cam: { x: 0.5, y: 0.6, z: 1.12, r: 0 } },
];
// Where each choice lives in the town: it glows when picked.
const SPOT = { creator: { left: '25%', top: '70%' }, campus: { left: '70%', top: '24%' } };

const still = () => typeof window !== 'undefined' && Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
const EASE = [0.2, 0.8, 0.2, 1];

// Dust in the stage lights: where each mote starts (%), its size, seconds to rise, head start, drift.
const MOTES = [[8, 7, 15, -3, 26], [19, 12, 21, -11, -18], [31, 5, 13, -6, 14], [44, 9, 18, -1, -30], [57, 6, 24, -15, 22], [66, 13, 17, -8, -12], [78, 7, 20, -4, 30], [89, 10, 14, -10, -24], [96, 5, 23, -13, 10]];

/* A title that arrives one word at a time, each rising out of its own line. */
const Words = ({ text, from = 0, reduced }) => text.split(' ').map((w, n) => (
    <React.Fragment key={n}>
        <span className="-mb-[0.16em] inline-block overflow-hidden pb-[0.16em] align-bottom">
            <motion.span className="inline-block" initial={reduced ? false : { y: '115%' }} animate={{ y: 0 }} transition={{ duration: 0.8, ease: EASE, delay: from + n * 0.09 }}>{w}</motion.span>
        </span>{' '}
    </React.Fragment>
));

/* The green word, stamped on after the rest. */
const Stamp = ({ children, delay, reduced }) => (
    <motion.span className="inline-block" initial={reduced ? false : { opacity: 0, scale: 1.8, rotate: -10 }} animate={{ opacity: 1, scale: 1, rotate: 0 }} transition={{ type: 'spring', stiffness: 420, damping: 17, delay }}>
        <Sticker subtle>{children}</Sticker>
    </motion.span>
);

const Rise = ({ children, delay, reduced, className, as: Tag = motion.div }) => (
    <Tag className={className} initial={reduced ? false : { opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.7, ease: EASE, delay }}>{children}</Tag>
);

// The two things to add, in a few words each.
const CHOICES = {
    creator: { ...PATHS.creator, line: 'Get paid to post.' },
    campus: { ...PATHS.campus, line: 'Pay less for shows.' },
};
// The same two for someone who already is one: named plainly, ticked, and not theirs to untick.
const HELD = {
    creator: { label: 'Creator', line: 'You’re already one.' },
    campus: { label: 'Student', line: 'You’re verified.' },
};

/* Ticked or not: a ring that fills green. */
const Tick = ({ on }) => (
    <span className={cn('flex h-[22px] w-[22px] shrink-0 items-center justify-center rounded-full border transition-colors duration-200', on ? 'border-neon-green bg-neon-green text-black' : 'border-white/35 text-transparent')}>
        <Check size={13} strokeWidth={3} />
    </span>
);

/*
 * A choice: a quiet card with its name, one line and a tick. Nothing else: the town above
 * is the picture, and it lights up where they pick (owner, 2027-01-02: cards with pictures,
 * green borders and a glow looked "too much").
 */
const CARD = 'block rounded-[1.25rem] px-3.5 py-3.5 text-left ring-1 ring-inset transition-colors duration-200';
const cardLook = on => (on ? 'bg-white/[0.1] ring-neon-green/60' : 'bg-white/[0.05] ring-white/[0.12]');

const Choice = React.forwardRef(({ label, line, on, delay, reduced, onClick }, ref) => {
    const Tag = onClick ? motion.button : motion.div;
    return (
        <Tag
            ref={ref}
            {...(onClick ? { type: 'button', 'aria-pressed': on, onClick, whileTap: { scale: 0.97 } } : {})}
            initial={reduced ? false : { opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, ease: EASE, delay }}
            className={cn(CARD, cardLook(on))}
            style={{ WebkitTapHighlightColor: 'transparent' }}
        >
            {/* The tick sits beside the name only, so the line under it has the card's full width. */}
            <span className="flex items-center justify-between gap-1.5">
                <span className="whitespace-nowrap font-heading text-[15.5px] font-extrabold leading-tight tracking-[-0.02em] text-white">{label}</span>
                <Tick on={on} />
            </span>
            <span className="mt-1 block text-[13px] leading-snug text-zinc-400">{line}</span>
        </Tag>
    );
});
Choice.displayName = 'Choice';

const MONO = 'font-mono text-[10px] font-bold uppercase tracking-[0.24em]';
const TITLE = 'font-heading text-[40px] font-extrabold leading-[1.05] tracking-[-0.035em] text-white min-[390px]:text-[44px]';
const LINE = 'text-[17px] leading-snug text-zinc-300';

const Welcome = ({ campus = true }) => {
    const t = useT();
    // Everyone sees the film once, and everyone sees both cards: what they already are is ticked.
    const isCreator = useCapability('creator');
    const isStudent = useCapability('campus');
    const cards = choiceCards({ isCreator, isStudent, campus });
    const held = Object.fromEntries(cards.map(c => [c.id, c.held]));
    const scenes = useMemo(() => SCENES.filter(s => campus || s.id !== 'campus'), [campus]);
    const last = scenes.length - 1;
    const [at, setAt] = useState(0);
    const [ready, setReady] = useState(false); // the first picture is in: the film starts
    const [moving, setMoving] = useState(false); // the camera is travelling: the picture goes soft
    const [picked, setPicked] = useState({});
    const [leaving, setLeaving] = useState(false);
    const reduced = useRef(still()).current;
    const refs = { creator: useRef(null), campus: useRef(null) };
    const scene = scenes[at];
    const picking = at === last;

    const next = useCallback(() => setAt(n => Math.min(n + 1, last)), [last]);

    // Each scene holds for its time, then the next comes by itself. With reduced motion it waits for a tap.
    useEffect(() => {
        if (!ready || !scene.ms || reduced) return undefined;
        const timer = setTimeout(next, scene.ms);
        return () => clearTimeout(timer);
    }, [ready, scene, reduced, next]);

    // Soft while the camera travels, sharp once it lands.
    useEffect(() => {
        if (at === 0 || reduced) return undefined;
        setMoving(true);
        const timer = setTimeout(() => setMoving(false), 650);
        return () => clearTimeout(timer);
    }, [at, reduced]);

    // Never stuck on a black screen if the picture is slow.
    useEffect(() => { const timer = setTimeout(() => setReady(true), 1500); return () => clearTimeout(timer); }, []);

    useEffect(() => {
        const onKey = (e) => { if (e.key === 'Escape') setAt(last); };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [last]);

    // The camera dives in as the film lifts, then what they picked flies down into the bar, one after the other.
    const finish = () => {
        if (leaving) return;
        const chosen = cards.filter(c => !c.held && picked[c.id]).map(({ id }) => id).map(id => ({ id, from: refs[id].current?.getBoundingClientRect() }));
        setLeaving(true);
        setTimeout(() => {
            // Then the N. asks whether to show them around (guide/TourOffer.jsx), once the last tab has landed.
            markNew();
            offerTour({ tour: 'around', title: 'Hi, I’m *Newbi.*', body: chosen.length ? 'Let me show you around, your new tab too. It’s quick.' : 'Let me show you around. It’s quick.', path: window.location.pathname, wait: chosen.length ? 620 + (chosen.length - 1) * 380 : 250 });
            markPathsSeen();
            chosen.forEach(({ id, from }, n) => setTimeout(() => { pickPath(id); flyToTab(from, id); }, 150 + n * 380));
        }, reduced ? 0 : 720);
    };

    const toggle = id => () => setPicked(p => ({ ...p, [id]: !p[id] }));
    const { x, y, r } = scene.cam;
    const z = scene.cam.z * (leaving ? 1.7 : 1);
    const opening = scene.id === 'hello';
    // The bars: shut, then a strip of film for the hello, then gone.
    const bars = !ready ? 0 : opening ? 74 : 100;
    const lit = !scene.night;
    const hello = t('Welcome to');

    return createPortal(
        <motion.div
            role="dialog"
            aria-modal="true"
            aria-label={t('Welcome to newbi.live')}
            className="dark fixed inset-0 z-[80] flex items-stretch justify-center bg-black text-white lg:items-center lg:bg-black/85"
            initial={{ opacity: 0 }}
            animate={{ opacity: leaving ? 0 : 1 }}
            transition={{ duration: reduced ? 0 : leaving ? 0.7 : 0.4, ease: leaving ? 'easeIn' : 'easeOut' }}
        >
            <div
                className="relative w-full max-w-[480px] touch-manipulation overflow-hidden bg-black lg:h-[min(780px,92dvh)] lg:max-w-[420px] lg:rounded-[2rem] lg:ring-1 lg:ring-white/10"
                onClick={picking ? undefined : next}
            >
                {/* ── The picture: one camera over the town. It comes up out of black behind the title. ── */}
                <div className={cn('absolute inset-0 transition-opacity ease-out', reduced ? 'duration-0' : 'duration-[2600ms]', ready ? 'opacity-100' : 'opacity-0')} style={{ transitionDelay: reduced ? '0ms' : '900ms' }} aria-hidden="true">
                    <div className="absolute inset-x-0 top-[37%] aspect-[5/4] -translate-y-1/2">
                        <motion.div
                            className="absolute inset-0 will-change-transform"
                            initial={false}
                            animate={{ x: `${(0.5 - x) * 100 * z}%`, y: `${(0.5 - y) * 100 * z}%`, scale: z, rotate: r }}
                            transition={{ duration: reduced || at === 0 ? 0 : leaving ? 0.8 : 2.3, ease: leaving ? [0.6, 0, 0.9, 0.4] : [0.7, 0, 0.2, 1] }}
                        >
                            {/* A slow push in, the whole time. */}
                            <div className={cn('absolute inset-0', !reduced && 'nb-welcome-push')}>
                                <img src={town} alt="" width="1280" height="1024" draggable="false" decoding="async" className="absolute inset-0 h-full w-full" />
                                {/* The same picture out of focus, shown while the camera travels. */}
                                {!reduced && <img src={town} alt="" width="1280" height="1024" draggable="false" className={cn('absolute inset-0 h-full w-full blur-[5px] transition-opacity duration-500 will-change-[opacity]', moving && lit ? 'opacity-75' : 'opacity-0')} />}
                                {/* Lights out for the hello; they come up for the three scenes and go out again for the choice. */}
                                <img
                                    src={townAtNight}
                                    alt=""
                                    width="1280"
                                    height="1024"
                                    draggable="false"
                                    onLoad={() => setReady(true)}
                                    className={cn('absolute inset-0 h-full w-full transition-opacity ease-out', reduced ? 'duration-0' : picking ? 'duration-[1600ms]' : 'duration-[900ms]', lit ? 'opacity-0' : 'opacity-100')}
                                />
                                {/* The choice: the part of town they add lights up in the dark. */}
                                {Object.entries(SPOT).map(([id, where]) => (
                                    <div key={id} className={cn('absolute aspect-square w-[46%] -translate-x-1/2 -translate-y-1/2 rounded-full transition-opacity duration-500', picking && (picked[id] || held[id]) ? 'opacity-100' : 'opacity-0')} style={{ ...where, background: 'radial-gradient(circle, rgba(57,255,20,0.42) 0%, rgba(57,255,20,0.14) 42%, transparent 68%)' }} />
                                ))}
                            </div>
                        </motion.div>
                    </div>

                    {/* Stage lights: two beams sweeping from the rig, brightest for the hello and the show. */}
                    {!reduced && (
                        <div className={cn('absolute inset-0 transition-opacity duration-1000', opening ? 'opacity-100' : scene.id === 'shows' ? 'opacity-70' : picking ? 'opacity-40' : 'opacity-30')}>
                            <span className="nb-welcome-beam" />
                            <span className="nb-welcome-beam nb-welcome-beam-2" />
                        </div>
                    )}
                    {/* Dust rising through them. */}
                    {!reduced && MOTES.map(([left, size, secs, delay, dx]) => (
                        <span key={left} className="nb-welcome-mote" style={{ left: `${left}%`, width: size, height: size, animationDuration: `${secs}s`, animationDelay: `${delay}s`, '--dx': `${dx}px` }} />
                    ))}
                    {/* The lights come on. */}
                    {!reduced && at === 1 && <span className="nb-welcome-flash" />}

                    {/* Dark at the edges, behind the title, and under the words. */}
                    <div className="absolute inset-0" style={{ background: 'radial-gradient(ellipse 85% 60% at 50% 36%, transparent 40%, rgba(0,0,0,0.78) 100%)' }} />
                    <div className={cn('absolute inset-0 bg-black transition-opacity duration-1000', opening ? 'opacity-[0.58]' : 'opacity-0')} />
                    <div className={cn('absolute inset-x-0 bottom-0 h-[62%] transition-opacity duration-700', opening ? 'opacity-0' : 'opacity-100')} style={{ background: 'linear-gradient(to top, #000 0%, #000 38%, rgba(0,0,0,0.78) 58%, transparent 100%)' }} />
                    <div className="absolute inset-x-0 top-0 h-[16%]" style={{ background: 'linear-gradient(#000 0%, transparent 100%)' }} />
                    {/* Film grain over everything. */}
                    {!reduced && <div className="nb-welcome-grain" />}
                </div>

                {/* ── The bars: shut at first, a strip of film for the hello, then gone ── */}
                <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-1/2 bg-black transition-transform duration-[1600ms] ease-[cubic-bezier(0.7,0,0.2,1)]" style={{ transform: `translateY(-${bars}%)`, transitionDelay: opening ? '700ms' : '0ms' }} />
                <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 bottom-0 h-1/2 bg-black transition-transform duration-[1600ms] ease-[cubic-bezier(0.7,0,0.2,1)]" style={{ transform: `translateY(${bars}%)`, transitionDelay: opening ? '700ms' : '0ms' }} />

                {/* ── How far along, and the way past it ── */}
                <div className="absolute inset-x-0 top-0 z-10 flex items-center gap-4 pl-6 pr-3 pt-[env(safe-area-inset-top)]">
                    <div className="flex flex-1 gap-1" aria-hidden="true">
                        {scenes.map((s, n) => (
                            <span key={s.id} className="h-[2px] flex-1 overflow-hidden bg-white/15">
                                <span
                                    key={n === at ? `run-${at}` : 'rest'}
                                    className={cn('block h-full origin-left bg-neon-green', (n > at || (n === at && !ready)) && 'scale-x-0', n === at && s.ms && ready && !reduced && 'nb-welcome-fill')}
                                    style={n === at && s.ms ? { animationDuration: `${s.ms}ms` } : undefined}
                                />
                            </span>
                        ))}
                    </div>
                    {!picking
                        ? <button type="button" onClick={(e) => { e.stopPropagation(); setAt(last); }} className={cn(MONO, 'flex h-12 items-center px-3 text-zinc-300 active:opacity-60')}>{t('Skip')}</button>
                        : <span className="h-12 w-3" />}
                </div>

                {/* ── The words ── */}
                <AnimatePresence mode="wait" initial={false}>
                    {scene.id === 'hello' ? (
                        // The title card. It leaves by coming at you: you fly through it into the town.
                        <motion.div key="hello" className="absolute inset-0 flex flex-col items-center justify-center px-8 text-center" exit={reduced ? { opacity: 0 } : { opacity: 0, scale: 1.9 }} transition={{ duration: reduced ? 0 : 0.6, ease: [0.6, 0, 0.9, 0.5] }}>
                            {ready && (
                                <>
                                    {/* "Welcome to", big, a letter at a time, each out of soft focus. */}
                                    <p className="font-heading text-[38px] font-extrabold leading-none tracking-[-0.03em] text-white [text-shadow:0_2px_24px_rgba(0,0,0,0.9)]" aria-label={hello}>
                                        {[...hello].map((ch, n) => (
                                            <motion.span key={n} aria-hidden="true" className="inline-block whitespace-pre" initial={reduced ? false : { opacity: 0, y: 18, filter: 'blur(8px)' }} animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }} transition={{ duration: 0.7, ease: EASE, delay: 0.3 + n * 0.055 }}>{ch}</motion.span>
                                        ))}
                                    </p>
                                    <div className="relative mt-4 aspect-[1433/697] h-[112px]">
                                        {/* A green glow swells up behind the logo and settles. */}
                                        {!reduced && <motion.span className="absolute -inset-x-[45%] -inset-y-[90%] rounded-full" style={{ background: 'radial-gradient(closest-side, rgba(57,255,20,0.42), rgba(57,255,20,0.12) 55%, transparent 100%)' }} initial={{ opacity: 0, scale: 0.5 }} animate={{ opacity: [0, 1, 0.55], scale: [0.5, 1.15, 1] }} transition={{ duration: 2.6, ease: 'easeOut', delay: 1.2, times: [0, 0.55, 1] }} />}
                                        {/* The logo comes out of the dark and into focus. */}
                                        <motion.div className="absolute inset-0" initial={reduced ? false : { opacity: 0, scale: 1.35, filter: 'blur(16px)' }} animate={{ opacity: 1, scale: 1, filter: 'blur(0px)' }} transition={{ duration: 1.9, ease: EASE, delay: 1.2 }}>
                                            <img src={logo} alt="newbi.live" width="1433" height="697" className="h-full w-full" />
                                            {/* A light passes over the letters. */}
                                            {!reduced && <span className="absolute inset-0 overflow-hidden" style={{ WebkitMaskImage: `url(${logo})`, maskImage: `url(${logo})`, WebkitMaskSize: '100% 100%', maskSize: '100% 100%' }}><span className="nb-welcome-shine" /></span>}
                                        </motion.div>
                                    </div>
                                </>
                            )}
                        </motion.div>
                    ) : (
                        <motion.div
                            key={scene.id}
                            className="absolute inset-x-0 bottom-0 flex flex-col px-6 pb-[calc(1.25rem+env(safe-area-inset-bottom))]"
                            exit={{ opacity: 0, y: reduced ? 0 : -12 }}
                            transition={{ duration: reduced ? 0 : 0.35, ease: 'easeIn' }}
                        >
                            {!picking ? (
                                <>
                                    <h2 className={TITLE}><Words text={t(scene.title)} from={0.7} reduced={reduced} /><Stamp delay={1.25} reduced={reduced}>{t(scene.word)}</Stamp></h2>
                                    <Rise as={motion.p} reduced={reduced} delay={1.45} className={cn(LINE, 'mt-4')}>{t(scene.line)}</Rise>
                                    <p className={cn(MONO, 'nb-welcome-hint mt-9 text-center text-zinc-500')}>{t('Tap to go on')}</p>
                                </>
                            ) : (
                                <>
                                    <h2 className={cn(TITLE, 'text-[30px] min-[390px]:text-[33px]')}><Words text={t('What brings you')} from={0.65} reduced={reduced} /><Stamp delay={1.1} reduced={reduced}>{t('here?')}</Stamp></h2>
                                    <div className="mt-5 space-y-2.5">
                                        {/* Shows: for everyone, so it is already ticked. */}
                                        <Choice label={t('I’m here for shows')} line={t('Concerts, festivals and guestlists.')} on delay={1.25} reduced={reduced} />
                                        <div className={cn('grid gap-2.5', cards.length > 1 ? 'grid-cols-2' : 'grid-cols-1')}>
                                            {cards.map(({ id, held: mine }, n) => (mine
                                                ? <Choice key={id} label={t(HELD[id].label)} line={t(HELD[id].line)} on delay={1.4 + n * 0.1} reduced={reduced} />
                                                : <Choice key={id} ref={refs[id]} label={t(CHOICES[id].label)} line={t(CHOICES[id].line)} on={Boolean(picked[id])} delay={1.4 + n * 0.1} reduced={reduced} onClick={toggle(id)} />
                                            ))}
                                        </div>
                                    </div>
                                    <Rise reduced={reduced} delay={1.7} className="pt-6">
                                        <Button size="lg" className="w-full" onClick={finish}>{t('Let’s go')}</Button>
                                    </Rise>
                                </>
                            )}
                        </motion.div>
                    )}
                </AnimatePresence>
            </div>
        </motion.div>,
        document.body,
    );
};

export default Welcome;

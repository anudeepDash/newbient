import { useCallback, useEffect, useRef, useState } from 'react';
import Sticker from '../components/Sticker';
import { Link } from 'react-router-dom';
import ArrowRight from 'lucide-react/dist/esm/icons/arrow-right';
import { PATHS } from './paths';
import useThrow from './useThrow';
import newbiIcon from '../../assets/logo/newbi-icon.svg';
import { useT } from '../../i18n';

/*
 * The brand mark as a big sticker, with a page's tags floating around it (the
 * creator and community pages; the home hero has its own, which are buttons).
 * The tags drift gently (CSS, off for reduced motion).
 */
export function BrandArt({ tags }) {
    const t = useT();
    return (
        // Phones: a small mark at the top of the hero. Desktop: the big visual on the right.
        <div aria-hidden="true" className="relative mx-auto aspect-square w-full max-w-[280px] sm:max-w-[360px] lg:max-w-[460px]">
            <div className="absolute inset-[12%] rounded-full bg-neon-green/25 blur-3xl dark:bg-neon-green/15" />
            <div className="absolute inset-[14%] rounded-[3rem] border border-gray-950/10 dark:border-white/10" style={{ backgroundImage: 'radial-gradient(currentColor 1px, transparent 1px)', backgroundSize: '18px 18px', color: 'rgba(0,0,0,0.12)' }} />
            <img src={newbiIcon} alt="" width="579" height="476" className="absolute left-1/2 top-1/2 w-[62%] -translate-x-1/2 -translate-y-1/2 rotate-[-8deg] drop-shadow-[0_24px_40px_rgba(0,0,0,0.25)]" />
            {tags.map((tag) => (
                <span key={tag.label} className={`nb-float absolute ${tag.pos}`} style={{ animationDelay: tag.delay }}>
                    <span className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border-2 px-2.5 py-1.5 font-heading text-[11px] font-extrabold shadow-[0_12px_30px_-12px_rgba(0,0,0,0.45)] sm:gap-2 sm:border-[3px] sm:px-4 sm:py-2.5 sm:text-[15px] ${tag.tilt} ${tag.accent
                        ? 'border-black bg-neon-green text-black'
                        : 'border-black bg-white text-gray-950 dark:border-white/80 dark:bg-[#111] dark:text-white'}`}>
                        <tag.icon className="h-3 w-3 sm:h-4 sm:w-4" aria-hidden="true" /> {t(tag.label)}
                    </span>
                </span>
            ))}
        </div>
    );
}

// The order the stickers light up in on their own: round the N., clockwise from "Go out".
const ROUND = ['go', 'campus', 'create', 'brand'];
const TURN_MS = 3500;

/*
 * One of the hero's stickers: a button that picks a path, and can be thrown
 * about. The picked one is green.
 */
function PathSticker({ path, order, active, onPick }) {
    const t = useT();
    const { ref, ...drag } = useThrow();
    const Icon = path.icon;
    return (
        <span className={`nb-float absolute z-10 ${path.pos}`} style={{ animationDelay: `${order * -1.6}s` }}>
            <button
                ref={ref}
                type="button"
                aria-pressed={active}
                onClick={() => onPick(path.id)}
                {...drag}
                className={`nb-path inline-flex min-h-[44px] cursor-pointer touch-pan-y select-none items-center gap-1.5 whitespace-nowrap rounded-full border-2 px-3.5 font-heading text-[13px] font-extrabold shadow-[0_12px_30px_-12px_rgba(0,0,0,0.45)] sm:gap-2 sm:border-[3px] sm:px-4 sm:text-[15px] lg:min-h-[50px] lg:px-5 lg:text-[17px] xl:min-h-[56px] xl:px-6 xl:text-[19px] ${active
                    ? 'border-black bg-neon-green text-black'
                    : 'border-black bg-white text-gray-950 hover:bg-neon-green/25 dark:border-white/80 dark:bg-[#111] dark:text-white dark:hover:bg-[#1f2a1c]'}`}
                style={{ rotate: `${path.tilt}deg` }}
            >
                <Icon className="h-4 w-4 lg:h-[18px] lg:w-[18px]" aria-hidden="true" /> {t(path.label)}
            </button>
        </span>
    );
}

// Where the picked sticker leads: one line and one main button. It slides in when the pick changes.
function PathLine({ path, announce, onChooseAudience }) {
    const t = useT();
    const body = useRef(null);
    const shown = useRef(path.id);
    useEffect(() => {
        if (shown.current === path.id) return;
        shown.current = path.id;
        if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
        body.current?.animate([{ opacity: 0, transform: 'translateY(14px)' }, { opacity: 1, transform: 'none' }], { duration: 320, easing: 'cubic-bezier(.3,1.3,.5,1)' });
    }, [path.id]);
    const cta = 'group inline-flex h-14 items-center justify-center gap-2 whitespace-nowrap rounded-full border-[3px] border-black bg-neon-green px-6 font-heading text-base font-extrabold text-black shadow-[4px_4px_0_#000] transition hover:-translate-y-0.5 hover:shadow-[6px_6px_0_#000] active:translate-y-0 active:shadow-[2px_2px_0_#000] sm:px-7';
    const more = 'inline-flex min-h-[44px] items-center whitespace-nowrap px-1 font-semibold text-gray-950 underline decoration-neon-green decoration-2 underline-offset-[6px] dark:text-white';
    const arrow = <ArrowRight size={18} className="transition-transform group-hover:translate-x-1" aria-hidden="true" />;
    return (
        <div ref={body}>
            {/* Room for two lines, so the button stays put from one pick to the next. */}
            <p aria-live={announce ? 'polite' : 'off'} className="min-h-[2.8em] max-w-[27rem] text-[18px] leading-[1.4] text-gray-700 dark:text-zinc-300 lg:text-[21px]">{t(path.text)}</p>
            <div className="mt-5 flex flex-wrap items-center gap-x-4 gap-y-2 lg:mt-6">
                {path.cta.href
                    ? <a href={path.cta.href} className={cta}>{t(path.cta.label)} {arrow}</a>
                    : <Link to={path.cta.to} onClick={() => onChooseAudience?.(path.cta.audience)} className={cta}>{t(path.cta.label)} {arrow}</Link>}
                {path.more.href
                    ? <a href={path.more.href} className={more}>{t(path.more.label)}</a>
                    : <Link to={path.more.to} className={more}>{t(path.more.label)}</Link>}
            </div>
        </div>
    );
}

/*
 * Hidden: tap the green dot of the N. five times and the lights go out, with a
 * torch at your finger or cursor. Tap or press Escape to turn them back on.
 */
function Torch({ start, onDone }) {
    const ref = useRef(null);
    useEffect(() => {
        const move = (e) => { ref.current?.style.setProperty('--x', `${e.clientX}px`); ref.current?.style.setProperty('--y', `${e.clientY}px`); };
        const key = (e) => { if (e.key === 'Escape') onDone(); };
        const armed = setTimeout(() => window.addEventListener('click', onDone), 400);
        const end = setTimeout(onDone, 15000);
        window.addEventListener('pointermove', move);
        window.addEventListener('keydown', key);
        return () => {
            clearTimeout(armed);
            clearTimeout(end);
            window.removeEventListener('click', onDone);
            window.removeEventListener('pointermove', move);
            window.removeEventListener('keydown', key);
        };
    }, [onDone]);
    return <div ref={ref} aria-hidden="true" className="nb-torch pointer-events-none fixed inset-0 z-[70]" style={{ '--x': `${start.x}px`, '--y': `${start.y}px` }} />;
}

/*
 * Home hero. The stickers around the N. are the way in: pick what you are here
 * for, and the one line and button under the headline change with it. Until
 * someone picks, the stickers take turns by themselves.
 */
export default function Hero({ onChooseAudience, hide = '' }) {
    const t = useT();
    const [picked, setPicked] = useState(PATHS[0].id);
    const [touched, setTouched] = useState(false); // someone picked: the stickers stop taking turns
    const [late, setLate] = useState(false);
    const [torch, setTorch] = useState(null);
    const card = useRef(null);
    const section = useRef(null);
    const dots = useRef({ n: 0, at: 0 });
    const paths = PATHS.filter((p) => p.id !== hide);
    const path = paths.find((p) => p.id === picked) || paths[0];

    // After hydration, so the prerendered page is the same for everyone.
    useEffect(() => {
        const want = new URLSearchParams(window.location.search).get('for');
        if (PATHS.some((p) => p.id === want)) { setPicked(want); setTouched(true); }
        setLate(new Date().getHours() < 5);
    }, []);

    // The stickers take turns. They wait while a mouse or keyboard is on a sticker, the
    // line or the button (so nothing changes as you press it), and while the hero is off screen.
    useEffect(() => {
        const el = section.current;
        if (touched || !el || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return undefined;
        const round = ROUND.filter((id) => id !== hide);
        let seen = true;
        const io = new IntersectionObserver(([e]) => { seen = e.isIntersecting; }, { threshold: 0.3 });
        io.observe(el);
        const turn = setInterval(() => {
            if (!seen || document.hidden || card.current?.matches(':hover') || el.querySelector('button:hover, :focus-visible')) return;
            setPicked((id) => round[(round.indexOf(id) + 1) % round.length]);
        }, TURN_MS);
        return () => { clearInterval(turn); io.disconnect(); };
    }, [touched, hide]);

    const pick = (id) => {
        setTouched(true);
        if (id === path.id) return;
        setPicked(id);
        // On a small phone the line and button can sit below the fold: bring them into view.
        requestAnimationFrame(() => card.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }));
    };
    const tapDot = (e) => {
        const now = Date.now();
        dots.current = { n: now - dots.current.at < 700 ? dots.current.n + 1 : 1, at: now };
        if (dots.current.n === 5) setTorch({ x: e.clientX, y: e.clientY });
    };
    const lightsOn = useCallback(() => setTorch(null), []);

    return (
        <section ref={section} aria-label={t('What are you here for?')} className="relative overflow-hidden lg:flex lg:min-h-[calc(100svh-65px)] lg:flex-col">
            {/* A soft colour wash: neon from the top right, a cool tint bottom left. */}
            <div aria-hidden="true" className="absolute inset-0">
                <div className="absolute inset-0 dark:hidden" style={{ background: 'radial-gradient(55% 55% at 88% 8%, rgba(57,255,20,0.32), transparent 70%), radial-gradient(45% 50% at 0% 85%, rgba(56,189,248,0.16), transparent 70%), radial-gradient(40% 40% at 45% 40%, rgba(255,255,255,0.7), transparent 70%)' }} />
                <div className="absolute inset-0 hidden dark:block" style={{ background: 'radial-gradient(55% 55% at 88% 8%, rgba(57,255,20,0.20), transparent 70%), radial-gradient(45% 50% at 0% 85%, rgba(56,189,248,0.10), transparent 70%)' }} />
            </div>

            <div className="relative mx-auto grid w-full max-w-[1600px] flex-1 content-center items-center gap-x-10 px-4 pb-14 pt-6 sm:px-6 sm:pt-10 lg:grid-cols-[minmax(0,7fr)_minmax(0,6fr)] lg:grid-rows-[auto_auto] lg:gap-y-8 lg:px-10 lg:py-7">
                <div className="lg:self-end">
                    <h1 className="font-heading text-[14.6vw] font-extrabold leading-[0.92] tracking-[-0.045em] text-gray-950 dark:text-white sm:text-[11vw] lg:text-[min(6.4vw,13svh)] 2xl:text-[7.2rem]">
                        <span className="nb-exit-l block">{t('We make')}</span>{' '}
                        <span className="nb-exit-r block">{t('young India')}</span>{' '}
                        <span className="nb-exit-l block"><Sticker tilt="-rotate-[2deg]">{t('show up.')}</Sticker></span>
                    </h1>
                </div>

                <div role="group" aria-label={t('What are you here for?')} className="relative mx-auto mt-4 h-[228px] w-full max-w-[310px] sm:h-[300px] sm:max-w-[380px] lg:row-span-2 lg:mt-0 lg:aspect-square lg:h-auto lg:max-w-[min(68svh,580px)]">
                    <div aria-hidden="true" className="absolute inset-[12%] rounded-full bg-neon-green/25 blur-3xl dark:bg-neon-green/15" />
                    <div aria-hidden="true" className="absolute inset-x-[16%] inset-y-[8%] rounded-[2rem] border border-gray-950/10 dark:border-white/10 lg:inset-[14%] lg:rounded-[3rem]" style={{ backgroundImage: 'radial-gradient(currentColor 1px, transparent 1px)', backgroundSize: '18px 18px', color: 'rgba(0,0,0,0.12)' }} />
                    <div aria-hidden="true" className={`nb-mark absolute left-1/2 top-[47%] aspect-[579/476] w-[45%] -translate-x-1/2 -translate-y-1/2 lg:left-[53%] lg:top-[46%] lg:w-[55%] nb-mark-${path.id}`}>
                        <img src={newbiIcon} alt="" width="579" height="476" draggable="false" className="h-full w-full drop-shadow-[0_24px_40px_rgba(0,0,0,0.25)]" />
                        <span onClick={tapDot} className="absolute bottom-0 right-0 h-[46%] w-[38%] rounded-full" />
                    </div>
                    {/* A quiet hint under the stickers until someone picks. */}
                    <p aria-hidden="true" className={`absolute left-1/2 top-full mt-1 hidden -translate-x-1/2 whitespace-nowrap text-[16px] font-semibold text-gray-600 transition-opacity duration-300 dark:text-zinc-400 lg:block ${touched ? 'opacity-0' : ''}`}>{late && <span>{t('Still up?')} </span>}{t('Pick one')}</p>
                    {paths.map((p, i) => <PathSticker key={p.id} path={p} order={i} active={p.id === path.id} onPick={pick} />)}
                </div>

                <div ref={card} className="mt-7 scroll-mb-4 scroll-mt-24 lg:mt-0 lg:self-start">
                    <PathLine path={path} announce={touched} onChooseAudience={onChooseAudience} />
                </div>
            </div>
            {torch && <Torch start={torch} onDone={lightsOn} />}
        </section>
    );
}

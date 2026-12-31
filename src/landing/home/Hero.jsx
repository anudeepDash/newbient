import { useCallback, useEffect, useRef, useState } from 'react';
import Sticker from '../components/Sticker';
import { Link } from 'react-router-dom';
import ArrowRight from 'lucide-react/dist/esm/icons/arrow-right';
import Building2 from 'lucide-react/dist/esm/icons/building-2';
import Megaphone from 'lucide-react/dist/esm/icons/megaphone';
import Ticket from 'lucide-react/dist/esm/icons/ticket';
import Music2 from 'lucide-react/dist/esm/icons/music-2';
import { PATHS } from './paths';
import useThrow from './useThrow';
import CardArt from './CardArt';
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

/*
 * One of the hero's stickers: a button that picks a path, and can be thrown
 * about. The picked one is green.
 */
function PathSticker({ path, order, active, nudge, onPick }) {
    const t = useT();
    const { ref, ...drag } = useThrow();
    const Icon = path.icon;
    return (
        <span className={`nb-float absolute z-10 ${path.pos}`} style={{ animationDelay: `${order * -1.6}s` }}>
            <span className={`block ${nudge && !active ? 'nb-nudge' : ''}`} style={{ '--n': order }}>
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
        </span>
    );
}

// What the picked sticker leads to. It slides in when the pick changes.
function PathCard({ path, event, animate, onChooseAudience }) {
    const t = useT();
    const body = useRef(null);
    useEffect(() => {
        if (!animate || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
        body.current?.animate([{ opacity: 0, transform: 'translateY(14px)' }, { opacity: 1, transform: 'none' }], { duration: 320, easing: 'cubic-bezier(.3,1.3,.5,1)' });
    }, [animate, path.id]);
    const cta = 'group inline-flex h-14 items-center justify-center gap-2 rounded-full border-[3px] border-black whitespace-nowrap bg-neon-green px-5 font-heading text-[15px] font-extrabold text-black sm:px-7 sm:text-base shadow-[4px_4px_0_#000] transition hover:-translate-y-0.5 hover:shadow-[6px_6px_0_#000] active:translate-y-0 active:shadow-[2px_2px_0_#000]';
    const more = 'inline-flex min-h-[44px] items-center whitespace-nowrap px-1 text-[15px] font-semibold sm:px-2 sm:text-base text-gray-950 underline decoration-neon-green decoration-2 underline-offset-[6px] dark:text-white';
    const arrow = <ArrowRight size={18} className="transition-transform group-hover:translate-x-1" aria-hidden="true" />;
    return (
        <div className="relative rounded-[1.75rem] border-2 border-black bg-white p-5 shadow-[0_24px_50px_-30px_rgba(0,0,0,0.45)] dark:border-white/80 dark:bg-[#111] sm:border-[3px] sm:p-7">
            {/* What you picked, in a picture, standing out of the corner. */}
            <div key={path.id} className={`absolute -top-9 right-3 origin-top-right ${path.id === 'go' ? 'rotate-[-4deg]' : ''} scale-[0.56] min-[350px]:scale-[0.7] sm:-top-10 sm:right-6 sm:scale-[0.86] ${animate ? 'nb-card-art' : ''}`}><CardArt id={path.id} event={event} /></div>
            <div ref={body}>
                <div aria-live="polite">
                    <h2 className="max-w-[calc(100%-7.4rem)] font-heading text-[1.5rem] font-extrabold leading-[1] tracking-[-0.04em] text-gray-950 dark:text-white sm:max-w-[calc(100%-11.5rem)] sm:text-[2rem] xl:text-[2.4rem]">{t(path.title)}</h2>
                    <p className="mt-3 text-[16px] leading-snug text-gray-700 dark:text-zinc-300 sm:text-lg">{t(path.text)}</p>
                </div>
                <div className="mt-4 flex flex-wrap items-center gap-x-2 gap-y-2 sm:mt-5 sm:gap-x-4">
                    {path.cta.href
                        ? <a href={path.cta.href} className={cta}>{t(path.cta.label)} {arrow}</a>
                        : <Link to={path.cta.to} onClick={() => onChooseAudience?.(path.cta.audience)} className={cta}>{t(path.cta.label)} {arrow}</Link>}
                    {path.more.href
                        ? <a href={path.more.href} className={more}>{t(path.more.label)}</a>
                        : <Link to={path.more.to} className={more}>{t(path.more.label)}</Link>}
                </div>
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
 * for and the card shows that one thing, with one main button.
 */
export default function Hero({ onChooseAudience, hide = '', events = [] }) {
    const t = useT();
    const [picked, setPicked] = useState(PATHS[0].id);
    const [touched, setTouched] = useState(false); // stops the stickers wiggling for attention
    const [late, setLate] = useState(false);
    const [torch, setTorch] = useState(null);
    const card = useRef(null);
    const dots = useRef({ n: 0, at: 0 });
    const paths = PATHS.filter((p) => p.id !== hide);
    const path = paths.find((p) => p.id === picked) || paths[0];

    const open = events.filter((e) => !e.saleClosed);
    const event = open.find((e) => e.image) || open[0];

    // After hydration, so the prerendered page is the same for everyone.
    useEffect(() => {
        const want = new URLSearchParams(window.location.search).get('for');
        if (PATHS.some((p) => p.id === want)) setPicked(want);
        setLate(new Date().getHours() < 5);
    }, []);

    const pick = (id) => {
        setTouched(true);
        if (id === path.id) return;
        setPicked(id);
        // On a small phone the card can sit below the fold: bring it into view.
        requestAnimationFrame(() => card.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }));
    };
    const tapDot = (e) => {
        const now = Date.now();
        dots.current = { n: now - dots.current.at < 700 ? dots.current.n + 1 : 1, at: now };
        if (dots.current.n === 5) setTorch({ x: e.clientX, y: e.clientY });
    };
    const lightsOn = useCallback(() => setTorch(null), []);

    return (
        <section aria-label={t('What are you here for?')} className="relative overflow-hidden lg:flex lg:min-h-[calc(100svh-65px)] lg:flex-col">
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
                    <p className="mt-4 font-heading text-[19px] font-bold leading-snug tracking-[-0.02em] text-gray-950 dark:text-white md:text-2xl lg:mt-6">
                        {late && <>{t('Still up? Same.')} </>}{t('What are you here for? Pick one.')}
                    </p>
                </div>

                <div role="group" aria-label={t('What are you here for?')} className="relative mx-auto mt-4 h-[228px] w-full max-w-[310px] sm:h-[300px] sm:max-w-[380px] lg:row-span-2 lg:mt-0 lg:aspect-square lg:h-auto lg:max-w-[min(68svh,580px)]">
                    <div aria-hidden="true" className="absolute inset-[12%] rounded-full bg-neon-green/25 blur-3xl dark:bg-neon-green/15" />
                    <div aria-hidden="true" className="absolute inset-x-[16%] inset-y-[8%] rounded-[2rem] border border-gray-950/10 dark:border-white/10 lg:inset-[14%] lg:rounded-[3rem]" style={{ backgroundImage: 'radial-gradient(currentColor 1px, transparent 1px)', backgroundSize: '18px 18px', color: 'rgba(0,0,0,0.12)' }} />
                    <div aria-hidden="true" className={`nb-mark absolute left-1/2 top-[47%] aspect-[579/476] w-[47%] -translate-x-1/2 -translate-y-1/2 lg:top-1/2 lg:w-[70%] nb-mark-${path.id}`}>
                        <img src={newbiIcon} alt="" width="579" height="476" draggable="false" className="h-full w-full drop-shadow-[0_24px_40px_rgba(0,0,0,0.25)]" />
                        <span onClick={tapDot} className="absolute bottom-0 right-0 h-[46%] w-[38%] rounded-full" />
                    </div>
                    {paths.map((p, i) => <PathSticker key={p.id} path={p} order={i} nudge={!touched} active={p.id === path.id} onPick={pick} />)}
                </div>

                <div ref={card} className="mt-14 w-full scroll-mb-4 scroll-mt-28 sm:mx-auto sm:mt-16 sm:max-w-[30rem] lg:mx-0 lg:mt-0 lg:max-w-[34rem] lg:self-start lg:pt-9">
                    <PathCard path={path} event={event} animate={touched} onChooseAudience={onChooseAudience} />
                </div>
            </div>
            {torch && <Torch start={torch} onDone={lightsOn} />}
        </section>
    );
}

import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import ArrowDown from 'lucide-react/dist/esm/icons/arrow-down';
import ArrowRight from 'lucide-react/dist/esm/icons/arrow-right';
import Volume2 from 'lucide-react/dist/esm/icons/volume-2';
import VolumeX from 'lucide-react/dist/esm/icons/volume-x';
import Sticker from '../components/Sticker';
import SectionHeading from '../components/SectionHeading';
import EnquiryForm from '../components/EnquiryForm';
import Faq from '../home/Faq';
import Stage from '../whatwedo/Stage';
import { SERVICES } from '../whatwedo/services';
import { createBeat } from '../whatwedo/beat';
import { useT } from '../../i18n';

const calm = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/*
 * newbi.live/what-we-do: what we do, as a small town that gets built while you scroll.
 * Each service adds a part to the set and, with sound on, a layer to the
 * beat. The services are ordinary text in ordinary flow, so the page works
 * without scripts, sound or motion. Prices, delivery and refunds stay on
 * /services.
 *
 * It ends on the encore: lights out, phones up. Hidden: typing "encore", or five
 * taps on the stage, plays it at any point.
 */
export default function WhatWeDoPage() {
    const t = useT();
    const steps = useRef([]);
    const stage = useRef(null);
    const beat = useRef(null);
    const taps = useRef({ n: 0, at: 0 });
    const encoreTimer = useRef(null);
    const [step, setStep] = useState(0);
    const [sound, setSound] = useState(false);
    const [encore, setEncore] = useState(false);

    // Which service has reached the reading line: under the stage on phones, mid-screen beside it.
    useEffect(() => {
        let frame = 0;
        const read = () => {
            frame = 0;
            const at = window.innerHeight * (window.innerWidth >= 1024 ? 0.6 : 0.84);
            setStep(steps.current.filter((el) => el && el.getBoundingClientRect().top < at).length);
        };
        const onScroll = () => { if (!frame) frame = requestAnimationFrame(read); };
        read();
        window.addEventListener('scroll', onScroll, { passive: true });
        window.addEventListener('resize', onScroll);
        return () => {
            cancelAnimationFrame(frame);
            window.removeEventListener('scroll', onScroll);
            window.removeEventListener('resize', onScroll);
        };
    }, []);

    const getBeat = useCallback(() => {
        if (!beat.current) {
            beat.current = createBeat({
                onPulse: () => {
                    if (!calm()) stage.current?.querySelector('.nb-build-set')?.animate([{ transform: 'scale(1.018)' }, { transform: 'scale(1)' }], { duration: 260, easing: 'ease-out' });
                },
            });
        }
        return beat.current;
    }, []);

    useEffect(() => { beat.current?.setLevel(step); }, [step]);
    // Never keep playing in a tab nobody is looking at, or after leaving the page.
    useEffect(() => {
        const onHide = () => { if (document.hidden) { beat.current?.stop(); setSound(false); } };
        document.addEventListener('visibilitychange', onHide);
        return () => {
            document.removeEventListener('visibilitychange', onHide);
            clearTimeout(encoreTimer.current);
            beat.current?.destroy();
            beat.current = null;
        };
    }, []);

    const toggleSound = () => {
        if (sound) { getBeat().stop(); setSound(false); } else setSound(getBeat().start(step));
    };

    const playEncore = useCallback(() => {
        setEncore(true);
        clearTimeout(encoreTimer.current);
        encoreTimer.current = setTimeout(() => setEncore(false), 9000);
    }, []);

    useEffect(() => {
        let typed = '';
        const onKey = (e) => {
            if (e.key.length !== 1 || e.target.closest?.('input, textarea, select, [contenteditable]')) return;
            typed = (typed + e.key.toLowerCase()).slice(-6);
            if (typed === 'encore') { typed = ''; playEncore(); }
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [playEncore]);

    const tapStage = () => {
        const now = Date.now();
        taps.current = { n: now - taps.current.at < 700 ? taps.current.n + 1 : 1, at: now };
        if (taps.current.n === 5) playEncore();
    };

    return (
        <div>
            <section className="relative overflow-hidden">
                <div aria-hidden="true" className="absolute inset-0" style={{ background: 'radial-gradient(55% 60% at 88% 0%, rgba(57,255,20,0.22), transparent 70%)' }} />
                <div className="relative mx-auto max-w-[1600px] px-4 pb-14 pt-16 sm:px-6 md:pt-24 lg:px-10">
                    <h1 className="font-heading text-[16.5vw] font-extrabold leading-[1] tracking-[-0.04em] text-gray-950 dark:text-white lg:text-[10.5vw]">
                        <span className="block">{t('We get you')}</span>{' '}
                        {/* Clear of the g and y above, and looser so the outlined letters do not run together. */}
                        <span className="mt-[0.16em] block tracking-[0.005em]"><Sticker>{t('noticed.')}</Sticker></span>
                    </h1>
                    <p className="mt-8 max-w-xl text-lg leading-snug text-gray-700 dark:text-zinc-300 md:text-xl">
                        {t('Marketing, creators, campus, PR and live events for brands, colleges and organisers. One team runs all of it.')}
                    </p>
                    <div className="mt-8 flex flex-wrap items-center gap-3">
                        <a href="#build" className="inline-flex h-14 items-center gap-2 rounded-full border-[3px] border-black bg-neon-green px-7 font-heading text-base font-extrabold text-black shadow-[4px_4px_0_#000] transition hover:-translate-y-0.5 active:translate-y-0">
                            {t('See what we do')} <ArrowDown size={18} aria-hidden="true" />
                        </a>
                        <a href="#enquire" className="inline-flex h-14 items-center rounded-full px-3 font-heading text-base font-bold text-gray-950 underline decoration-neon-green decoration-2 underline-offset-8 dark:text-white">{t('Get a plan')}</a>
                    </div>
                </div>
            </section>

            <section id="build" aria-label={t('What we do')} className="mx-auto max-w-[1600px] scroll-mt-16 lg:grid lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-14 lg:px-10">
                <div className="sticky top-[64px] z-10 bg-[#F4F2EC] px-3 pb-3 pt-2 dark:bg-[#050505] lg:order-2 lg:top-[88px] lg:h-[calc(100svh-112px)] lg:self-start lg:p-0">
                    <div ref={stage} className="nb-build relative flex h-[50svh] max-h-[460px] flex-col overflow-hidden rounded-[1.75rem] bg-[#0b0b0d] text-white ring-1 ring-white/10 lg:h-full lg:max-h-none lg:rounded-[2.25rem]">
                        <div className="min-h-0 flex-1" onClick={tapStage}><Stage step={step} encore={encore || step > SERVICES.length} /></div>
                        <button type="button" onClick={toggleSound} aria-label={sound ? t('Turn the sound off') : t('Turn the sound on')} className="absolute bottom-3 right-3 inline-flex h-11 w-11 items-center justify-center rounded-full border border-white/25 bg-black/60 text-white transition-colors hover:bg-white hover:text-black lg:bottom-5 lg:right-5 lg:h-12 lg:w-12">
                            {sound ? <Volume2 size={19} aria-hidden="true" /> : <VolumeX size={19} aria-hidden="true" />}
                        </button>
                    </div>
                </div>

                <ol className="px-4 pb-[12svh] sm:px-6 lg:px-0 lg:pb-[22svh]">
                    {SERVICES.map((s, i) => (
                        <li key={s.id} ref={(el) => { steps.current[i] = el; }} className="nb-build-step flex min-h-[44svh] flex-col justify-start pt-[7svh] lg:min-h-[72svh] lg:justify-center lg:pt-0" data-now={step === i + 1 || undefined}>
                            <h2 className="font-heading text-[11vw] font-extrabold leading-[0.95] tracking-[-0.045em] text-gray-950 dark:text-white sm:text-6xl lg:text-[4.6vw]">{t(s.name)}</h2>
                            <p className="mt-4 max-w-md text-[17px] leading-relaxed text-gray-700 dark:text-zinc-300 lg:text-xl">{t(s.text)}</p>
                        </li>
                    ))}
                    <li ref={(el) => { steps.current[SERVICES.length] = el; }} className="nb-build-step flex min-h-[44svh] flex-col items-start justify-start pt-[7svh] lg:min-h-[72svh] lg:justify-center lg:pt-0" data-now={step > SERVICES.length || undefined}>
                        <h2 className="font-heading text-[11vw] font-extrabold leading-[0.95] tracking-[-0.045em] text-gray-950 dark:text-white sm:text-6xl lg:text-[4.6vw]">{t('And the encore.')}</h2>
                        <p className="mt-4 max-w-md text-[17px] leading-relaxed text-gray-700 dark:text-zinc-300 lg:text-xl">{t('Lights down, phones up. That is what we plan for: people filming, posting and talking about you.')}</p>
                        <a href="#enquire" className="mt-7 inline-flex h-14 items-center gap-2 rounded-full border-[3px] border-black bg-neon-green px-7 font-heading text-base font-extrabold text-black shadow-[4px_4px_0_#000] transition hover:-translate-y-0.5 active:translate-y-0">{t('Get a plan')} <ArrowRight size={18} aria-hidden="true" /></a>
                    </li>
                </ol>
            </section>

            <Faq />

            <section id="enquire" aria-labelledby="plan-title" className="scroll-mt-20 border-t border-gray-950/10 py-20 dark:border-white/10 md:py-32">
                <div className="mx-auto grid max-w-[1600px] gap-12 px-4 sm:px-6 lg:grid-cols-[0.9fr_1.1fr] lg:px-10">
                    <div className="self-start lg:sticky lg:top-28">
                        <SectionHeading id="plan-title" eyebrow="Work with us" title="What are you" highlight="planning?" text="Pick one service or all eight. Tell us what you need and the team replies by email." />
                        <Link to="/services" className="mt-8 inline-flex min-h-[44px] items-center gap-2 font-semibold text-gray-950 underline decoration-neon-green decoration-2 underline-offset-4 dark:text-white">{t('How pricing and delivery work')} <ArrowRight size={16} aria-hidden="true" /></Link>
                    </div>
                    <EnquiryForm page="what-we-do" />
                </div>
            </section>
        </div>
    );
}

import { useState } from 'react';
import ArrowUpRight from 'lucide-react/dist/esm/icons/arrow-up-right';
import BadgePercent from 'lucide-react/dist/esm/icons/badge-percent';
import Coins from 'lucide-react/dist/esm/icons/coins';
import HeartHandshake from 'lucide-react/dist/esm/icons/heart-handshake';
import IdCard from 'lucide-react/dist/esm/icons/id-card';
import art from '../../assets/campus/campus.webp';
import SectionHeading from '../components/SectionHeading';
import Timeline from '../components/Timeline';
import EnquiryForm from '../components/EnquiryForm';
import Sticker from '../components/Sticker';
import Wordmark from '../home/Wordmark';
import { appUrl } from '../links';
import { CAMPUS_LIVE } from '../../lib/campus';
import { useT } from '../../i18n';

const STUDENTS = [
    { icon: BadgePercent, t: 'Student prices', d: 'Lower prices on shows, agreed with the people running them. You get the code, you book as usual.' },
    { icon: Coins, t: 'Tasks', d: 'Try something, share a show, help at a fest. Our team checks it and your Newbi points arrive.' },
    { icon: HeartHandshake, t: 'Be a brand’s ambassador', d: 'Apply to a brand you like. If you’re picked, its logo sits beside your name, and you get a certificate at the end.' },
    { icon: IdCard, t: 'One check, once a year', d: 'Your college email, or a photo of your student ID that we delete as soon as we’ve checked it.' },
];

const STEPS = [
    { t: 'Tell us the brand', d: 'What you’re launching, which colleges or cities matter, and how many ambassadors you want.' },
    { t: 'Students apply', d: 'Only students whose college we’ve confirmed can apply. They tell us why them, and answer your question.' },
    { t: 'We pick the team', d: 'We read every application and choose people who know their campus.' },
    { t: 'They get to work', d: 'Ambassadors get your tasks in the app and send proof of each one. Our team checks every one.' },
    { t: 'It ends properly', d: 'Everyone who stays to the last day gets a certificate with your name on it.' },
];

// The same numbers as the case studies.
const PROOF = [
    { name: 'HP OMEN', n: '65', label: 'campuses across India' },
    { name: 'College Rivals', n: '55', label: 'campuses across India' },
    { name: 'OnePlus', n: '16', label: 'campuses' },
];

/*
 * newbi.live/campus: what Campus gives students, and how a brand gets ambassadors.
 * Until Campus is open to everyone (CAMPUS_LIVE) the student button says so
 * instead of leading to a page they can't see.
 */
export default function CampusPage() {
    const t = useT();
    const [audience, setAudience] = useState('brand');
    const button = 'inline-flex h-14 items-center justify-center gap-2 whitespace-nowrap rounded-full px-6 font-heading text-base xl:px-8';
    return (
        <div>
            <section className="relative overflow-hidden">
                <div aria-hidden="true" className="absolute inset-0">
                    <div className="absolute inset-0 dark:hidden" style={{ background: 'radial-gradient(55% 55% at 88% 8%, rgba(57,255,20,0.32), transparent 70%), radial-gradient(45% 50% at 0% 85%, rgba(139,92,246,0.14), transparent 70%)' }} />
                    <div className="absolute inset-0 hidden dark:block" style={{ background: 'radial-gradient(55% 55% at 88% 8%, rgba(57,255,20,0.20), transparent 70%), radial-gradient(45% 50% at 0% 85%, rgba(139,92,246,0.12), transparent 70%)' }} />
                </div>
                <div className="relative mx-auto grid w-full max-w-[1600px] items-center gap-6 px-4 pb-14 pt-10 sm:px-6 md:pt-16 lg:grid-cols-[1.15fr_1fr] lg:px-10 lg:pb-20">
                    <div>
                        <h1 className="font-heading font-extrabold leading-[0.92] tracking-[-0.045em] text-gray-950 dark:text-white text-[17vw] sm:text-[12vw] lg:text-[7.4vw] 2xl:text-[8.4rem]">
                            <span className="block">{t('College,')}</span>{' '}
                            <span className="block"><Sticker tilt="-rotate-[2deg]">{t('but better.')}</Sticker></span>
                        </h1>
                        <p className="mt-6 max-w-lg text-lg leading-snug text-gray-700 dark:text-zinc-300 md:text-xl">
                            {t('Student prices, tasks that earn points, and a way to be an ambassador for brands you like.')}
                        </p>
                        <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
                            {CAMPUS_LIVE
                                ? <a href={appUrl('/campus')} className={`${button} border-[3px] border-black bg-neon-green font-extrabold text-black shadow-[4px_4px_0_#000] transition hover:-translate-y-0.5 hover:shadow-[6px_6px_0_#000]`}>{t('I’m a student')} <ArrowUpRight size={18} aria-hidden="true" /></a>
                                : <p className={`${button} border-2 border-dashed border-gray-950/30 font-bold text-gray-800 dark:border-white/30 dark:text-zinc-200`}>{t('Opening for students soon')}</p>}
                            <a href="#enquire" className={`${button} ${CAMPUS_LIVE ? 'bg-white/60 font-bold text-gray-950 ring-1 ring-inset ring-black/[0.08] hover:bg-white/80 dark:bg-white/[0.08] dark:text-white dark:ring-white/15 dark:hover:bg-white/[0.14]' : 'border-[3px] border-black bg-neon-green font-extrabold text-black shadow-[4px_4px_0_#000] hover:-translate-y-0.5 hover:shadow-[6px_6px_0_#000]'} transition`}>{t('I want to reach students')}</a>
                        </div>
                    </div>
                    <img src={art} alt="" width="720" height="602" className="mx-auto w-[78%] max-w-[560px] drop-shadow-[0_24px_30px_rgba(0,0,0,0.28)] lg:w-full" />
                </div>
            </section>

            <section aria-labelledby="students-title" className="border-t border-gray-950/10 py-20 dark:border-white/10 md:py-28">
                <div className="mx-auto max-w-[1600px] px-4 sm:px-6 lg:px-10">
                    <SectionHeading id="students-title" index="01" eyebrow="For students" title="What you get" highlight="on Campus." />
                    <ul className="mt-12 grid gap-4 md:grid-cols-2">
                        {STUDENTS.map(p => (
                            <li key={p.t} className="nb-reveal flex gap-5 rounded-[1.75rem] border border-gray-950/10 bg-white/60 p-6 dark:border-white/10 dark:bg-white/[0.03] md:p-8">
                                <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gray-950 text-neon-green dark:bg-white/[0.06]"><p.icon size={22} aria-hidden="true" /></span>
                                <div>
                                    <h3 className="font-heading text-2xl font-bold tracking-[-0.02em] text-gray-950 dark:text-white">{t(p.t)}</h3>
                                    <p className="mt-2 text-base leading-relaxed text-gray-600 dark:text-zinc-400 md:text-lg">{t(p.d)}</p>
                                </div>
                            </li>
                        ))}
                    </ul>
                </div>
            </section>

            <section aria-labelledby="ambassadors-title" className="border-t border-gray-950/10 py-20 dark:border-white/10 md:py-28">
                <div className="mx-auto grid max-w-[1600px] gap-14 px-4 sm:px-6 lg:grid-cols-[0.9fr_1.1fr] lg:px-10">
                    <SectionHeading id="ambassadors-title" index="02" eyebrow="For brands" title="Your own team" highlight="on campus." text="Students who speak for your brand at their own college. We find them, brief them and check their work." className="self-start lg:sticky lg:top-28" />
                    <Timeline steps={STEPS.map(s => ({ ...s, t: t(s.t), d: t(s.d) }))} />
                </div>
            </section>

            <section aria-labelledby="proof-title" className="border-t border-gray-950/10 py-20 dark:border-white/10 md:py-28">
                <div className="mx-auto max-w-[1600px] px-4 sm:px-6 lg:px-10">
                    <SectionHeading id="proof-title" index="03" eyebrow="Our campus work" title="We’ve been" highlight="to college." />
                    <ul className="mt-12 grid gap-4 md:grid-cols-3">
                        {PROOF.map(c => (
                            <li key={c.name} className="nb-reveal rounded-[1.75rem] border border-gray-950/10 bg-white/60 p-6 dark:border-white/10 dark:bg-white/[0.03] md:p-8">
                                <p className="font-heading text-6xl font-extrabold tracking-[-0.04em] text-gray-950 dark:text-white md:text-7xl">{c.n}</p>
                                <p className="mt-1 text-base text-gray-600 dark:text-zinc-400">{t(c.label)}</p>
                                <p className="mt-6 font-heading text-xl font-bold text-gray-950 dark:text-white">{c.name}</p>
                            </li>
                        ))}
                    </ul>
                </div>
            </section>

            <section id="enquire" aria-labelledby="ask-title" className="scroll-mt-20 border-t border-gray-950/10 py-20 dark:border-white/10 md:py-28">
                <div className="mx-auto grid max-w-[1600px] gap-12 px-4 sm:px-6 lg:grid-cols-[0.9fr_1.1fr] lg:px-10">
                    <SectionHeading id="ask-title" index="04" eyebrow="Brands, organisers and fests" title="Reach" highlight="students." text="Tell us what you’re planning and at which colleges. We reply by email." className="self-start lg:sticky lg:top-28" />
                    <EnquiryForm audience={audience} onAudienceChange={setAudience} page="campus" />
                </div>
            </section>
            <Wordmark />
        </div>
    );
}

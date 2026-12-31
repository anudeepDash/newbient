import { Link, useLocation } from 'react-router-dom';
import ArrowLeft from 'lucide-react/dist/esm/icons/arrow-left';
import ArrowRight from 'lucide-react/dist/esm/icons/arrow-right';
import ClosingCta from '../components/ClosingCta';
import LoopFilm from '../work/LoopFilm';
import { CASES, casePath, findCase } from '../work/cases';
import { PHOTOS, PINNACA } from '../work/media';
import { useT } from '../../i18n';

const WRAP = 'mx-auto max-w-[1600px] px-4 sm:px-6 lg:px-10';
const FRAME = 'overflow-hidden rounded-[1.5rem] border-2 border-black bg-zinc-900 dark:border-white/70';
const H2 = 'font-heading text-[2.4rem] font-extrabold leading-[0.98] tracking-[-0.04em] text-gray-950 dark:text-white sm:text-5xl lg:text-6xl';
const BODY = 'text-lg leading-relaxed text-gray-700 dark:text-zinc-300 md:text-xl md:leading-relaxed';

function Photo({ photo, className = '', eager = false, position = '' }) {
    const t = useT();
    return (
        <div className={`${FRAME} ${className}`}>
            <img src={photo.src} alt={t(photo.alt)} width={photo.width} height={photo.height} loading={eager ? 'eager' : 'lazy'} decoding="async" className={`h-full w-full object-cover ${position}`} />
        </div>
    );
}

function Facts({ facts }) {
    const t = useT();
    return (
        <dl className="grid grid-cols-2 gap-x-6 gap-y-8 lg:flex lg:justify-between lg:gap-10">
            {facts.map(([value, label]) => (
                <div key={label} className="flex flex-col-reverse justify-end">
                    <dt className="mt-2 max-w-[11rem] text-[16px] leading-snug text-gray-600 dark:text-zinc-400">{t(label)}</dt>
                    <dd className="whitespace-nowrap font-heading text-[2.5rem] font-extrabold leading-none tracking-[-0.045em] text-gray-950 dark:text-white sm:text-6xl xl:text-7xl">{t(value)}</dd>
                </div>
            ))}
        </dl>
    );
}

// What goes under each of Pinnaca's chapters.
const CHAPTER_MEDIA = {
    street: () => (
        <ul className="-mx-4 mt-10 flex snap-x gap-4 overflow-x-auto px-4 pb-2 sm:mx-0 sm:grid sm:grid-cols-3 sm:gap-6 sm:overflow-visible sm:px-0 lg:gap-10">
            {PINNACA.clips.map((clip) => (
                <li key={clip.src} className="w-[66vw] shrink-0 snap-center sm:w-auto">
                    <LoopFilm film={clip} className="aspect-[9/16] rounded-[1.75rem] border-2 border-black dark:border-white/70" />
                    <p className="mt-3 font-heading text-lg font-bold text-gray-950 dark:text-white">{clip.caption}</p>
                </li>
            ))}
        </ul>
    ),
    // Three photos of equal height on wide screens; the first one full width on a phone.
    paper: () => (
        <div className="mt-10 grid grid-cols-2 gap-4 sm:gap-6 lg:grid-cols-[1.25fr_0.8fr_0.8fr]">
            <Photo photo={PINNACA.paper[0]} className="col-span-2 aspect-[5/4] lg:col-span-1" />
            <Photo photo={PINNACA.paper[1]} className="aspect-[4/5]" />
            <Photo photo={PINNACA.paper[2]} className="aspect-[4/5]" />
        </div>
    ),
    screens: () => (
        <>
            <div className="mt-10 grid grid-cols-[1.3333fr_0.75fr] gap-3 sm:gap-6">
                <Photo photo={PINNACA.boards[0]} className="col-span-2 aspect-video" />
                <Photo photo={PINNACA.boards[1]} className="aspect-[4/3]" />
                <Photo photo={PINNACA.boards[2]} className="aspect-[3/4]" />
            </div>
            <p className="mt-4 text-[15px] text-gray-600 dark:text-zinc-400">Mockups with the real artwork.</p>
        </>
    ),
    // All 14 ads: a wall on wide screens, two rows to swipe on a phone. Then how they ran.
    ads: ({ steps }) => (
        <>
            <ul tabIndex={0} aria-label="The 14 ads" className="nb-posters -mx-4 mt-10 grid auto-cols-[34vw] grid-flow-col grid-rows-2 gap-3 overflow-x-auto px-4 sm:mx-0 sm:auto-cols-[22vw] sm:px-0 lg:grid-flow-row lg:grid-cols-7 lg:grid-rows-none lg:gap-4 lg:overflow-visible">
                {PINNACA.ads.map((ad) => (
                    <li key={ad.act}><img src={ad.src} alt={`Pinnaca ad for ${ad.act}`} width="440" height="550" loading="lazy" decoding="async" className="w-full rounded-xl" /></li>
                ))}
            </ul>
            <ol className="mt-12 grid gap-x-8 gap-y-8 sm:grid-cols-2 md:mt-16 lg:grid-cols-4">
                {steps.map(([title, text], i) => (
                    <li key={title} className="border-t-2 border-gray-950 pt-4 dark:border-white">
                        <h3 className="font-heading text-2xl font-extrabold tracking-[-0.03em] text-gray-950 dark:text-white"><span className="tabular-nums">{i + 1}.</span> {title}</h3>
                        <p className="mt-2 text-[17px] leading-snug text-gray-600 dark:text-zinc-400">{text}</p>
                    </li>
                ))}
            </ol>
        </>
    ),
    // Stage photos, with the "supported by" slide from the festival's own screens among them.
    night: () => (
        <>
            <div className="mt-10 grid grid-cols-2 gap-3 sm:gap-6 lg:grid-cols-4">
                <Photo photo={PINNACA.stage} className="aspect-[4/5] lg:col-span-2" />
                <Photo photo={PINNACA.smoke} className="aspect-[4/5] lg:col-span-2" />
                <Photo photo={PINNACA.crowd} className="aspect-[4/5]" />
                {PINNACA.night.slice(0, 3).map((p) => <Photo key={p.src} photo={p} className="aspect-[4/5]" />)}
                <Photo photo={PINNACA.supported} className="col-span-2 aspect-video lg:aspect-auto" />
                {PINNACA.night.slice(3).map((p) => <Photo key={p.src} photo={p} className="aspect-[4/5]" />)}
            </div>
            <p className="mt-4 text-[15px] text-gray-600 dark:text-zinc-400">Dhanda Nyoliwala at Pinnaca. Photos by @kavya.jpeg, edits by @arnavanee.</p>
        </>
    ),
};

function Did({ item }) {
    const t = useT();
    return (
        <ol className="border-t-2 border-gray-950 dark:border-white">
            {item.did.map(([title, text]) => (
                <li key={title} className="grid gap-x-8 gap-y-1.5 border-b border-gray-950/15 py-6 dark:border-white/15 md:grid-cols-[1fr_1.3fr] md:py-8">
                    <h3 className="font-heading text-2xl font-extrabold leading-tight tracking-[-0.03em] text-gray-950 dark:text-white">{t(title)}</h3>
                    <p className="text-lg leading-snug text-gray-600 dark:text-zinc-400">{t(text)}</p>
                </li>
            ))}
        </ol>
    );
}

/* One case study, newbi.live/work/<slug>. The text is in src/landing/work/cases.js. */
export default function CaseStudyPage() {
    const t = useT();
    const { pathname } = useLocation();
    const item = findCase(pathname.replace(/\/+$/, '').split('/').pop());
    if (!item) return null;
    const photos = PHOTOS[item.slug] || [];
    const cover = photos[0];
    const isFestival = Boolean(item.chapters);
    const rest = isFestival ? [] : photos.slice(1);
    const posters = rest.length > 0 && rest[0].width > rest[0].height;
    const next = CASES[(CASES.indexOf(item) + 1) % CASES.length];

    return (
        <article>
            <header className={`${WRAP} pt-6 md:pt-10`}>
                <Link to="/work" className="inline-flex min-h-[44px] items-center gap-2 font-semibold text-gray-700 hover:text-gray-950 dark:text-zinc-300 dark:hover:text-white">
                    <ArrowLeft size={18} aria-hidden="true" /> {t('All work')}
                </Link>
                <div className={cover && !isFestival ? 'mt-6 grid items-end gap-8 md:mt-10 lg:grid-cols-[1.25fr_1fr] lg:gap-16' : 'mt-6 md:mt-10'}>
                    <div className="lg:pb-4">
                        <h1 className="font-heading text-[15vw] font-extrabold leading-[0.9] tracking-[-0.055em] text-gray-950 dark:text-white sm:text-8xl xl:text-[9rem]">{t(item.name)}</h1>
                        <p className="mt-5 max-w-xl text-xl leading-snug text-gray-700 dark:text-zinc-300 md:mt-7 md:text-2xl">{t(item.line)}</p>
                    </div>
                    {cover && !isFestival && <Photo photo={cover} eager className="aspect-[4/5] lg:max-h-[42rem] lg:w-full" />}
                </div>
                {isFestival && (
                    <>
                        <LoopFilm film={PINNACA.ledPhone} className="mt-8 aspect-[3/2] rounded-[1.5rem] border-2 border-black dark:border-white/70 sm:hidden" />
                        <LoopFilm film={PINNACA.led} className="mt-10 hidden aspect-[4/1] rounded-[1.75rem] border-2 border-black dark:border-white/70 sm:block md:mt-14" />
                    </>
                )}
            </header>

            <section aria-label={t('The numbers')} className={`${WRAP} py-12 md:py-20`}>{item.factsTitle && <h2 className="mb-8 font-heading text-2xl font-extrabold tracking-[-0.03em] text-gray-950 dark:text-white">{t(item.factsTitle)}</h2>}<Facts facts={item.facts} /></section>

            <section aria-labelledby="problem-title" className="border-t border-gray-950/10 py-14 dark:border-white/10 md:py-24">
                <div className={`${WRAP} grid gap-6 lg:grid-cols-2 lg:gap-16`}>
                    <h2 id="problem-title" className={H2}>{t(item.problemTitle)}</h2>
                    <p className={`${BODY} max-w-2xl`}>{t(item.problem)}</p>
                </div>
            </section>

            {isFestival && item.chapters.map((c) => {
                const Media = CHAPTER_MEDIA[c.id];
                return (
                    <section key={c.id} aria-labelledby={`${c.id}-title`} className="border-t border-gray-950/10 py-14 dark:border-white/10 md:py-24">
                        <div className={WRAP}>
                            <div className="grid gap-6 lg:grid-cols-2 lg:gap-16">
                                <h2 id={`${c.id}-title`} className={H2}>{t(c.title)}</h2>
                                <p className={`${BODY} max-w-2xl`}>{t(c.text)}</p>
                            </div>
                            <Media steps={c.steps} />
                        </div>
                    </section>
                );
            })}

            <section aria-labelledby="did-title" className="border-t border-gray-950/10 py-14 dark:border-white/10 md:py-24">
                <div className={WRAP}>
                    <h2 id="did-title" className={`${H2} mb-8 md:mb-12`}>{isFestival ? t('What else we ran') : t('What we did')}</h2>
                    <Did item={item} />
                    {item.credit && <p className="mt-6 text-[15px] text-gray-600 dark:text-zinc-400">{t(item.credit)}</p>}
                    {posters && (
                        <ul className="mt-12 grid gap-4 sm:gap-6 md:mt-16 lg:grid-cols-3">
                            {rest.map((p) => <li key={p.src}><Photo photo={p} className="aspect-[2/1]" /></li>)}
                        </ul>
                    )}
                    {rest.length > 0 && !posters && (
                        <ul className={`mt-12 grid gap-4 sm:gap-6 md:mt-16 ${rest.length > 1 ? 'grid-cols-2 lg:grid-cols-3' : 'max-w-xl'}`}>
                            {rest.map((p, i) => <li key={p.src} className={rest.length === 3 && i === 0 ? 'col-span-2 lg:col-span-1' : ''}><Photo photo={p} className={rest.length === 3 && i === 0 ? 'aspect-square lg:aspect-[4/5]' : 'aspect-[4/5]'} position={rest.length === 3 && i === 0 ? 'object-[50%_60%]' : ''} /></li>)}
                        </ul>
                    )}
                </div>
            </section>

            <Link to={casePath(next.slug)} className="group block border-t border-gray-950/10 dark:border-white/10">
                <span className={`${WRAP} flex items-center justify-between gap-6 py-10 md:py-16`}>
                    <span>
                        <span className="block text-lg text-gray-600 dark:text-zinc-400">{t('Next')}</span>
                        <span className="mt-1 block font-heading text-4xl font-extrabold tracking-[-0.045em] text-gray-950 dark:text-white sm:text-6xl lg:text-7xl">{t(next.name)}</span>
                    </span>
                    <ArrowRight className="h-9 w-9 shrink-0 text-gray-950 transition-transform group-hover:translate-x-2 dark:text-white md:h-14 md:w-14" aria-hidden="true" />
                </span>
            </Link>

            <ClosingCta title="Want one like" highlight="this?" text="Tell us who you want to reach. We reply by email." cta={{ label: 'Work with us', to: '/#enquire' }} />
        </article>
    );
}

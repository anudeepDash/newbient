import { Link } from 'react-router-dom';
import ArrowRight from 'lucide-react/dist/esm/icons/arrow-right';
import Sticker from '../components/Sticker';
import SectionHeading from '../components/SectionHeading';
import ClosingCta from '../components/ClosingCta';
import { CASES, casePath, findCase } from '../work/cases';
import { PHOTOS, PINNACA } from '../work/media';
import { PhotoCase, TypeCase, WideCase } from '../work/CaseCard';
import LoopFilm from '../work/LoopFilm';
import ShowArchive from '../work/ShowArchive';
import { useT } from '../../i18n';

const WRAP = 'mx-auto max-w-[1600px] px-4 sm:px-6 lg:px-10';

// The newest case leads the page. Wide screens: one scene, the LED film lighting up the photo and words
// below it (landing.css, .nb-lead-*: every edge between them fades).
// Phones: one poster, the photo with the words on it (the film would be a thin strip).
function LeadCase({ item }) {
    const t = useT();
    const { crowd } = PINNACA;
    return (
        <article className="overflow-hidden rounded-[1.75rem] border-2 border-black bg-black text-white dark:border-white/70 md:rounded-[2.25rem]">
            <LoopFilm film={PINNACA.led} frameClass="" videoClass="nb-lead-film" className="z-10 hidden aspect-[4/1] w-full sm:block" />
            <Link to={casePath(item.slug)} className="nb-lead-glow group relative block sm:-mt-[7%] sm:min-h-[25rem] sm:pt-[7%] xl:min-h-[31rem]">
                <div className="nb-lead-photo relative overflow-hidden sm:absolute sm:inset-y-0 sm:right-0 sm:w-[52%] xl:w-[47%]">
                    <img src={crowd.src} alt={t(crowd.alt)} width={crowd.width} height={crowd.height} className="block aspect-[3/4] w-full object-cover transition-transform duration-700 group-hover:scale-[1.03] sm:absolute sm:inset-0 sm:aspect-auto sm:h-full sm:object-[50%_20%]" />
                    <div aria-hidden="true" className="absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-t from-black to-transparent sm:hidden" />
                </div>
                <div className="relative -mt-24 flex flex-col justify-between gap-6 p-5 pt-0 sm:mt-0 sm:max-w-[62%] sm:gap-10 sm:p-8 xl:p-12">
                    <div>
                        <h2 className="whitespace-nowrap font-heading text-[clamp(2.4rem,13vw,3.6rem)] font-extrabold leading-[0.92] tracking-[-0.055em] sm:whitespace-normal sm:text-6xl xl:whitespace-nowrap xl:text-[6.5rem]">{t(item.name)}</h2>
                        <p className="mt-3 max-w-md text-[17px] leading-snug text-zinc-200 sm:mt-4 sm:text-xl sm:text-zinc-300">{t(item.line)}</p>
                    </div>
                    <span className="inline-flex h-14 items-center justify-center gap-2 rounded-full bg-neon-green px-7 font-heading font-extrabold text-black transition-transform group-hover:scale-[1.03] sm:self-start">
                        {t('See how we did it')} <ArrowRight size={18} className="transition-transform group-hover:translate-x-1" aria-hidden="true" />
                    </span>
                </div>
            </Link>
        </article>
    );
}

/*
 * newbi.live/work: the case studies (src/landing/work/cases.js), then every show
 * in the admin's portfolio.
 */
export default function WorkPage() {
    const t = useT();
    const campus = CASES.filter((c) => c.kind === 'campus');
    const growth = CASES.filter((c) => c.kind === 'growth');
    return (
        <div>
            <section className={`${WRAP} pb-16 pt-12 md:pb-28 md:pt-20`}>
                <h1 className="font-heading text-[17vw] font-extrabold leading-[0.88] tracking-[-0.055em] text-gray-950 dark:text-white sm:text-[13vw] lg:text-[10.5rem]">
                    {t('They')} <Sticker>{t('showed up.')}</Sticker>
                </h1>
                <p className="mb-10 mt-8 max-w-xl text-lg leading-snug text-gray-600 dark:text-zinc-400 md:mb-14 md:mt-14 md:text-xl">{t('A festival, a tour, campuses and brands that needed more customers. Here’s how we did each one.')}</p>
                <LeadCase item={findCase('pinnaca-2026')} />
            </section>

            <section aria-labelledby="campus-title" className="border-t border-gray-950/10 py-14 dark:border-white/10 md:py-24">
                <div className={WRAP}>
                    <SectionHeading id="campus-title" title="On" highlight="campus." text="What it takes to get students to stop, sign up and stay." />
                    {/* Two columns, the second one lower, so each number has room. */}
                    <ul className="mt-10 grid gap-x-10 gap-y-16 sm:grid-cols-2 md:mt-14 lg:gap-x-20 lg:gap-y-24">
                        {campus.map((item, i) => (
                            <li key={item.slug} className={i % 2 ? 'sm:translate-y-24' : ''}><PhotoCase item={item} /></li>
                        ))}
                    </ul>
                </div>
            </section>

            <section aria-labelledby="creators-title" className="border-t border-gray-950/10 py-14 dark:border-white/10 sm:mt-24 md:py-24">
                <div className={WRAP}>
                    <SectionHeading id="creators-title" title="With" highlight="creators." text="Local people, posting about a show in their own city." />
                    <div className="mt-10 md:mt-14"><WideCase item={findCase('jasmine-sandlas')} photo={PHOTOS['jasmine-sandlas'][1]} /></div>
                </div>
            </section>

            <section aria-labelledby="growth-title" className="border-t border-gray-950/10 py-14 dark:border-white/10 md:py-24">
                <div className={WRAP}>
                    <SectionHeading id="growth-title" title="Growing a" highlight="business." text="Ads, tracking and follow-up for brands with no event at all." />
                    <ul className="mt-10 grid gap-5 md:mt-14 lg:grid-cols-2">
                        {growth.map((item, i) => <li key={item.slug}><TypeCase item={item} green={i === 0} /></li>)}
                    </ul>
                </div>
            </section>

            <ShowArchive />

            <ClosingCta title="Yours could be" highlight="next." text="Tell us who you want to reach. We reply by email." cta={{ label: 'Work with us', to: '/#enquire' }} />
        </div>
    );
}

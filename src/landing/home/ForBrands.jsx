import { Link } from 'react-router-dom';
import ArrowRight from 'lucide-react/dist/esm/icons/arrow-right';
import SectionHeading from '../components/SectionHeading';
import { SERVICES } from '../whatwedo/services';
import { useT } from '../../i18n';

const STEPS = [
    ['Brief', 'Tell us who you want to reach, where and when.'],
    ['Plan', 'We send a plan, a timeline and a quote.'],
    ['Run', 'Our crew runs it and keeps you updated.'],
    ['Report', 'You get the content, links and numbers.'],
];

/*
 * The home page's one section for brands, colleges and organisers: what we run,
 * how it goes, and a link to the full page (/what-we-do). Older links to
 * #about, #brands and #services land here.
 */
export default function ForBrands() {
    const t = useT();
    return (
        <section id="services" aria-labelledby="brands-title" className="relative scroll-mt-20 border-t border-gray-950/10 py-16 dark:border-white/10 md:py-28">
            <span id="about" className="absolute top-0 scroll-mt-20" aria-hidden="true" />
            <span id="brands" className="absolute top-0 scroll-mt-20" aria-hidden="true" />
            <div className="mx-auto grid max-w-[1600px] gap-10 px-4 sm:px-6 lg:grid-cols-[1.05fr_0.95fr] lg:gap-20 lg:px-10">
                <div>
                    <SectionHeading
                        id="brands-title"
                        title="Plans are easy. We're the crew"
                        highlight="that runs them."
                        text="For brands, colleges and organisers. One team for the event, the creators and the marketing around it."
                    />
                    <ul aria-label={t('What we run')} className="nb-reveal mt-8 flex flex-wrap gap-2">
                        {SERVICES.map((s) => (
                            <li key={s.id} className="rounded-full border border-gray-950/20 px-4 py-2.5 font-heading text-[15px] font-bold text-gray-950 dark:border-white/20 dark:text-white">{t(s.name)}</li>
                        ))}
                    </ul>
                    <Link to="/what-we-do" className="group mt-8 inline-flex h-14 items-center gap-2 rounded-full bg-gray-950 px-7 font-heading text-base font-bold text-white transition hover:scale-[1.03] active:scale-[0.98] dark:bg-white dark:text-black">
                        {t('See what we do')} <ArrowRight size={18} className="transition-transform group-hover:translate-x-1" aria-hidden="true" />
                    </Link>
                </div>
                <ol className="self-center">
                    {STEPS.map(([name, text], i) => (
                        <li key={name} className="nb-reveal flex gap-5 border-t border-gray-950/10 py-5 first:border-t-0 dark:border-white/10">
                            <span aria-hidden="true" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border-[3px] border-black bg-neon-green font-heading text-[15px] font-extrabold text-black">{i + 1}</span>
                            <span>
                                <span className="block font-heading text-2xl font-extrabold tracking-[-0.03em] text-gray-950 dark:text-white">{t(name)}</span>
                                <span className="mt-0.5 block text-[16px] leading-snug text-gray-600 dark:text-zinc-400">{t(text)}</span>
                            </span>
                        </li>
                    ))}
                </ol>
            </div>
        </section>
    );
}

import { Link } from 'react-router-dom';
import ArrowRight from 'lucide-react/dist/esm/icons/arrow-right';
import SectionHeading from '../components/SectionHeading';
import { SERVICES } from '../whatwedo/services';
import { useT } from '../../i18n';
import billboard3d from '../../assets/landing/billboard-3d.webp';
import campus3d from '../../assets/landing/campus-3d.webp';

const STEPS = [
    ['Brief', 'Tell us who you want to reach, where and when.'],
    ['Plan', 'We send a plan, a timeline and a quote.'],
    ['Run', 'Our crew runs it and keeps you updated.'],
    ['Report', 'You get the content, links and numbers.'],
];

// The eight services, split by who usually asks for them.
const SIDES = [
    { id: 'brand', title: 'For brands', text: 'Get young people talking about you.', services: ['creators', 'brands', 'social', 'pr'], art: { src: billboard3d, width: 367, height: 440, size: 'h-[104px] min-[350px]:h-[150px] sm:h-[210px] lg:h-[180px] xl:h-[220px]' }, cta: 'Plan a campaign' },
    { id: 'college', title: 'For colleges', text: 'A fest your campus remembers.', services: ['campus', 'artists', 'events', 'ground'], art: { src: campus3d, width: 520, height: 435, size: 'h-[84px] min-[350px]:h-[112px] min-[390px]:h-[128px] sm:h-[190px] lg:h-[140px] xl:h-[190px]' }, cta: 'Plan a fest' },
];

function Side({ side, onChooseAudience }) {
    const t = useT();
    return (
        <li className="relative flex flex-col rounded-[1.75rem] border-2 border-black bg-white p-5 dark:border-white/70 dark:bg-[#111] sm:p-8">
            {/* The picture stands out of the card's top corner. */}
            <img src={side.art.src} alt="" width={side.art.width} height={side.art.height} loading="lazy" className={`absolute -top-10 right-3 w-auto drop-shadow-[0_18px_20px_rgba(0,0,0,0.35)] sm:-top-14 sm:right-6 ${side.art.size}`} />
            <h3 className="font-heading text-[1.75rem] font-extrabold leading-none tracking-[-0.04em] text-gray-950 dark:text-white sm:text-4xl">{t(side.title)}</h3>
            <p className="mt-2.5 max-w-[10.5rem] text-[16px] leading-snug text-gray-600 dark:text-zinc-400 sm:max-w-[15rem] sm:text-lg lg:max-w-[11.5rem] xl:max-w-[15rem]">{t(side.text)}</p>
            <ul className="mt-9 flex-1 sm:mt-14">
                {side.services.map((id) => {
                    const s = SERVICES.find((x) => x.id === id);
                    return (
                        <li key={id} className="border-t border-gray-950/15 py-3 font-heading text-xl font-extrabold tracking-[-0.025em] text-gray-950 dark:border-white/15 dark:text-white sm:text-2xl">{t(s.name)}</li>
                    );
                })}
            </ul>
            <Link to="/#enquire" onClick={() => onChooseAudience?.(side.id)} className="group mt-5 inline-flex h-14 items-center gap-2 self-start rounded-full border-2 border-black bg-neon-green px-7 font-heading text-base font-extrabold text-black shadow-[4px_4px_0_#000] transition hover:-translate-y-0.5">
                {t(side.cta)} <ArrowRight size={18} className="transition-transform group-hover:translate-x-1" aria-hidden="true" />
            </Link>
        </li>
    );
}

/*
 * The home page's section for brands and colleges: what we run for each, how it
 * goes, and a link to the full page (/what-we-do). Older links to #about,
 * #brands and #services land here.
 */
export default function ForBrands({ onChooseAudience }) {
    const t = useT();
    return (
        <section id="services" aria-labelledby="brands-title" className="relative scroll-mt-20 border-t border-gray-950/10 py-14 dark:border-white/10 md:py-20">
            <span id="about" className="absolute top-0 scroll-mt-20" aria-hidden="true" />
            <span id="brands" className="absolute top-0 scroll-mt-20" aria-hidden="true" />
            <div className="mx-auto max-w-[1600px] px-4 sm:px-6 lg:px-10">
                <SectionHeading id="brands-title" title="You plan it." highlight="We run it." text="One team for the event, the creators and the marketing around it." />
                <ul className="mt-20 grid gap-20 sm:mt-28 lg:grid-cols-2 lg:gap-6">
                    {SIDES.map((side) => <Side key={side.id} side={side} onChooseAudience={onChooseAudience} />)}
                </ul>
                <ol aria-label={t('How it goes')} className="mt-12 grid gap-x-8 gap-y-6 sm:grid-cols-2 md:mt-16 lg:grid-cols-4">
                    {STEPS.map(([name, text], i) => (
                        <li key={name} className="flex gap-4">
                            <span aria-hidden="true" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border-2 border-black bg-neon-green font-heading text-[15px] font-extrabold text-black">{i + 1}</span>
                            <span>
                                <span className="block font-heading text-xl font-extrabold tracking-[-0.03em] text-gray-950 dark:text-white">{t(name)}</span>
                                <span className="mt-0.5 block text-[15px] leading-snug text-gray-600 dark:text-zinc-400">{t(text)}</span>
                            </span>
                        </li>
                    ))}
                </ol>
                <Link to="/what-we-do" className="mt-9 inline-flex min-h-[44px] items-center gap-2 font-semibold text-gray-950 underline decoration-neon-green decoration-2 underline-offset-[6px] dark:text-white">
                    {t('See everything we do')} <ArrowRight size={16} aria-hidden="true" />
                </Link>
            </div>
        </section>
    );
}

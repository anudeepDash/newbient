import Sticker from '../components/Sticker';
import { Link } from 'react-router-dom';
import ArrowRight from 'lucide-react/dist/esm/icons/arrow-right';
import WorkPoster from '../components/WorkPoster';
import { useT } from '../../i18n';

/*
 * Nights we built: a row of posters to swipe or scroll sideways, on a black
 * stage, ending on a link to the archive. Posters straighten up as they reach
 * the middle (landing.css, .nb-poster).
 */
export default function CaseStudies({ items = [] }) {
    const t = useT();
    if (!items.length) return null;
    const size = 'w-[62vw] shrink-0 snap-center sm:w-[38vw] lg:w-[min(23vw,340px)]';
    return (
        <section id="work" aria-labelledby="work-title" className="relative scroll-mt-16 overflow-hidden bg-black py-14 text-white [--nb-ghost:rgba(255,255,255,0.4)] md:py-20">
            <div aria-hidden="true" className="pointer-events-none absolute inset-0" style={{ background: 'radial-gradient(60% 50% at 50% 110%, rgba(57,255,20,0.14), transparent 70%)' }} />
            <div className="relative mx-auto flex max-w-[1600px] flex-wrap items-end justify-between gap-x-6 gap-y-3 px-4 sm:px-6 lg:px-10">
                <h2 id="work-title" className="font-heading text-[2.6rem] font-extrabold leading-[0.95] tracking-[-0.04em] sm:text-6xl lg:text-7xl">
                    {t('Nights we')} <Sticker subtle>{t('built.')}</Sticker>
                </h2>
                <Link to="/work" className="inline-flex min-h-[44px] items-center gap-2 font-semibold underline decoration-neon-green decoration-2 underline-offset-[6px]">
                    {t('Full archive')} <ArrowRight size={16} aria-hidden="true" />
                </Link>
            </div>
            <ol tabIndex={0} aria-label={t('Nights we built.')} className="nb-posters relative mt-8 flex snap-x snap-proximity gap-5 overflow-x-auto px-4 pb-4 pt-3 sm:px-6 md:mt-12 md:gap-8 lg:px-10">
                {items.map((item, i) => (
                    <li key={item.id} className={`nb-poster ${size}`}><WorkPoster item={item} eager={i < 2} /></li>
                ))}
                <li className={`nb-poster ${size}`}>
                    <Link to="/work" className="group flex aspect-[4/5] flex-col justify-end rounded-[1.5rem] border border-dashed border-white/30 p-6 transition-colors hover:border-neon-green">
                        <span className="font-heading text-4xl font-extrabold leading-[0.95] tracking-[-0.04em]">{t('And many')} <span className="text-neon-green">{t('more.')}</span></span>
                        <span className="mt-4 inline-flex items-center gap-1.5 font-semibold">{t('Full archive')} <ArrowRight size={16} className="transition-transform group-hover:translate-x-1" aria-hidden="true" /></span>
                    </Link>
                </li>
            </ol>
        </section>
    );
}

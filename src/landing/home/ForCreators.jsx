import ArrowRight from 'lucide-react/dist/esm/icons/arrow-right';
import ArrowUpRight from 'lucide-react/dist/esm/icons/arrow-up-right';
import { Link } from 'react-router-dom';
import SectionHeading from '../components/SectionHeading';
import { APP_LINKS, sizedImage } from '../links';
import { useT } from '../../i18n';
import reel3d from '../../assets/landing/reel-3d.webp';

// The campaign creators can join right now, with what it gives and what it asks.
function OpenCampaign({ campaign: c }) {
    const t = useT();
    const facts = [
        c.reward && ['You get', c.reward],
        c.minInstagramFollowers && ['You need', t('{count}+ Instagram followers', { count: Number(c.minInstagramFollowers).toLocaleString('en-IN') })],
    ].filter(Boolean);
    return (
        <a href={APP_LINKS.campaign(c.id)} className="group block overflow-hidden rounded-[1.75rem] border-2 border-black bg-white transition-transform duration-300 hover:-translate-y-1 dark:border-white/70 dark:bg-[#111]">
            {c.thumbnail && <img src={sizedImage(c.thumbnail, 1280)} alt="" width="1280" height="720" loading="lazy" decoding="async" className="aspect-video w-full object-cover" />}
            <span className="block p-5 sm:p-6">
                <span className="inline-flex items-center rounded-full border-2 border-black bg-neon-green px-3 py-1 font-heading text-[13px] font-extrabold text-black">{t('Open now')}</span>
                <span className="mt-3 block font-heading text-2xl font-extrabold leading-[1.05] tracking-[-0.03em] text-gray-950 dark:text-white sm:text-3xl">{c.title}</span>
                {facts.length > 0 && (
                    <span className="mt-4 grid gap-3 sm:grid-cols-2">
                        {facts.map(([label, value]) => (
                            <span key={label} className="block">
                                <span className="block text-[14px] text-gray-500 dark:text-zinc-400">{t(label)}</span>
                                <span className="block font-heading text-[17px] font-bold leading-snug text-gray-950 dark:text-white">{value}</span>
                            </span>
                        ))}
                    </span>
                )}
                <span className="mt-5 inline-flex h-12 items-center gap-1.5 rounded-full bg-gray-950 px-5 font-heading text-[15px] font-bold text-white transition-colors group-hover:bg-neon-green group-hover:text-black dark:bg-white dark:text-black">
                    {t('See the campaign')} <ArrowUpRight size={15} aria-hidden="true" />
                </span>
            </span>
        </a>
    );
}

/*
 * The home page's section for creators: what they get, the cities with a creator
 * group, and a campaign that is open now. With nothing open, the 3D phone stands there.
 */
export default function ForCreators({ campaigns = [], groups = [] }) {
    const t = useT();
    const campaign = campaigns.find((c) => c.spotsLeft !== 0);
    const cities = [...new Set(groups.filter((g) => g.isActive !== false).map((g) => g.city).filter(Boolean))].sort();
    return (
        <section id="creators" aria-labelledby="creators-title" className="scroll-mt-20 overflow-hidden border-t border-gray-950/10 py-14 dark:border-white/10 md:py-20">
            <div className="mx-auto grid max-w-[1600px] items-center gap-10 px-4 sm:px-6 lg:grid-cols-[1fr_1.05fr] lg:gap-16 lg:px-10">
                <div>
                    <SectionHeading id="creators-title" title="Post it." highlight="Get rewarded." text="Pick a campaign, make the reel, and earn passes, products or paid work. It's free to join." />
                    <div className="nb-reveal mt-7 flex flex-wrap items-center gap-x-5 gap-y-2">
                        <a href={APP_LINKS.creatorApply} className="group inline-flex h-14 items-center gap-2 rounded-full border-2 border-black bg-neon-green px-7 font-heading text-base font-extrabold text-black shadow-[4px_4px_0_#000] transition hover:-translate-y-0.5">
                            {t('Become a creator')} <ArrowRight size={18} className="transition-transform group-hover:translate-x-1" aria-hidden="true" />
                        </a>
                        <Link to="/creator" className="inline-flex min-h-[44px] items-center font-semibold text-gray-950 underline decoration-neon-green decoration-2 underline-offset-[6px] dark:text-white">{t('How it works')}</Link>
                    </div>
                    {cities.length > 1 && (
                        <div className="nb-reveal mt-9">
                            <p className="text-[15px] text-gray-600 dark:text-zinc-400">{t('Creator groups in {count} cities', { count: cities.length })}</p>
                            <ul className="mt-3 flex flex-wrap gap-2">
                                {cities.map((c) => <li key={c} className="rounded-full border-2 border-black/80 px-3.5 py-1.5 font-heading text-[15px] font-bold text-gray-950 dark:border-white/40 dark:text-white">{c}</li>)}
                            </ul>
                        </div>
                    )}
                </div>
                <div className="nb-reveal">
                    {campaign
                        ? <OpenCampaign campaign={campaign} />
                        : <img src={reel3d} alt="" width="339" height="440" loading="lazy" className="mx-auto h-[340px] w-auto drop-shadow-[0_24px_30px_rgba(0,0,0,0.35)] lg:h-[440px]" />}
                </div>
            </div>
        </section>
    );
}

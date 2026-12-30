import ArrowUpRight from 'lucide-react/dist/esm/icons/arrow-up-right';
import SectionHeading from '../components/SectionHeading';
import { APP_LINKS, sizedImage } from '../links';
import { useT } from '../../i18n';

const parts = (iso) => {
    const d = new Date(`${iso}T00:00:00+05:30`);
    if (Number.isNaN(d.getTime())) return { day: '', mon: '', wd: '' };
    const f = (o) => d.toLocaleDateString('en-IN', { ...o, timeZone: 'Asia/Kolkata' });
    return { day: f({ day: '2-digit' }), mon: f({ month: 'short' }), wd: f({ weekday: 'short' }) };
};

const isTrip = (e) => /\btrip\b/i.test(e.category || '');
const cta = (e) => (isTrip(e) ? 'See the trip' : e.isTicketed ? 'Get tickets' : e.hasGuestlist ? 'Get on the list' : e.giveawaySlug ? 'Enter giveaway' : 'See event');
// A ticketed show opens its ticket page, a giveaway's card the giveaway, everything else its guestlist/event page.
const hrefOf = (e) => (e.isTicketed ? APP_LINKS.tickets(e.id)
    : !e.hasGuestlist && e.giveawaySlug ? APP_LINKS.giveaway(e.giveawaySlug) : APP_LINKS.event(e.id));

function EventCard({ e, wide }) {
    const t = useT();
    const { day, mon, wd } = parts(e.date);
    return (
        <li className="nb-reveal">
            <a href={hrefOf(e)} className={`group block ${wide ? 'md:grid md:grid-cols-[1.5fr_1fr] md:items-center md:gap-12' : ''}`}>
                <span className="relative block aspect-[16/10] overflow-hidden rounded-[1.5rem] ring-1 ring-black/10 dark:ring-white/10" style={{ background: e.ambientColor || undefined }}>
                    {e.image
                        ? <img src={sizedImage(e.image, 900)} alt="" width="880" height="550" loading="lazy" decoding="async" className="absolute inset-0 h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.04]" />
                        : <span className="absolute inset-0 bg-gradient-to-br from-neon-green/40 to-sky-400/30" />}
                    {/* The date flips over like a station board as it comes into view. */}
                    <span className="nb-flip absolute left-3 top-3 flex h-[74px] w-[68px] flex-col items-center justify-center rounded-2xl bg-[#0b0b0d] text-white shadow-lg">
                        <span className="font-heading text-[30px] font-extrabold leading-none tracking-[-0.04em]">{day}</span>
                        <span className="mt-1 text-[12px] font-semibold text-zinc-300">{mon}, {wd}</span>
                    </span>
                </span>
                <span className={`mt-4 flex items-start justify-between gap-4 ${wide ? 'md:mt-0 md:flex-col md:gap-8' : ''}`}>
                    <span className="min-w-0">
                        <span className={`block font-heading text-2xl font-extrabold leading-[1.05] tracking-[-0.03em] text-gray-950 dark:text-white ${wide ? 'md:text-5xl' : 'md:text-3xl'}`}>{e.title}</span>
                        <span className="mt-1.5 block text-[15px] text-gray-600 dark:text-zinc-400">
                            {isTrip(e) && e.city ? t('{place}, from {city}', { place: e.location, city: e.city }) : [e.location, e.city].filter(Boolean).join(', ')}
                        </span>
                    </span>
                    <span className="inline-flex h-11 shrink-0 items-center gap-1.5 rounded-full bg-gray-950 px-4 font-heading text-[14px] font-bold text-white transition-colors group-hover:bg-neon-green group-hover:text-black dark:bg-white dark:text-black">
                        {t(cta(e))} <ArrowUpRight size={15} aria-hidden="true" />
                    </span>
                </span>
            </a>
        </li>
    );
}

// The next public events, as poster cards. Anything whose booking has already ended is left out.
export default function Upcoming({ events = [], index = null }) {
    const t = useT();
    const open = events.filter((e) => !e.saleClosed);
    if (!open.length) return null;
    return (
        <section id="upcoming" aria-labelledby="upcoming-title" className="scroll-mt-20 border-t border-gray-950/10 py-16 dark:border-white/10 md:py-28">
            <div className="mx-auto max-w-[1600px] px-4 sm:px-6 lg:px-10">
                <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
                    <SectionHeading id="upcoming-title" index={index} title="Coming" highlight="up." />
                    <a href={APP_LINKS.explore} className="nb-reveal inline-flex min-h-[44px] items-center gap-2 font-semibold text-gray-950 underline decoration-neon-green decoration-2 underline-offset-[6px] dark:text-white">
                        {t('See everything')} <ArrowUpRight size={16} aria-hidden="true" />
                    </a>
                </div>
                <ul className={`mt-8 grid gap-10 md:mt-12 md:gap-6 ${open.length === 1 ? '' : open.length === 2 ? 'md:grid-cols-2' : 'md:grid-cols-3'}`}>
                    {open.map((e) => <EventCard key={e.id} e={e} wide={open.length === 1} />)}
                </ul>
            </div>
        </section>
    );
}

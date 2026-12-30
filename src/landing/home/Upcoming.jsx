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
                {/* Posters are 16:9 everywhere in the admin: show the whole poster, with nothing on top of it. */}
                <span className="relative block aspect-video overflow-hidden rounded-[1.5rem] ring-1 ring-black/10 dark:ring-white/10" style={{ background: e.ambientColor || undefined }}>
                    {e.image
                        ? <img src={sizedImage(e.image, wide ? 1280 : 900)} alt="" width="1280" height="720" loading="lazy" decoding="async" className="absolute inset-0 h-full w-full object-contain" />
                        : <span className="absolute inset-0 bg-gradient-to-br from-neon-green/40 to-sky-400/30" />}
                </span>
                <span className={`mt-4 block ${wide ? 'md:mt-0' : ''}`}>
                    <span className={`flex items-center gap-4 ${wide ? 'md:flex-col md:items-start md:gap-6' : ''}`}>
                        {/* The date flips over like a station board as it comes into view. */}
                        <span className="nb-flip flex h-[74px] w-[68px] shrink-0 flex-col items-center justify-center rounded-2xl bg-[#0b0b0d] text-white ring-1 ring-inset ring-white/15">
                            <span className="font-heading text-[30px] font-extrabold leading-none tracking-[-0.04em]">{day}</span>
                            <span className="mt-1 text-[12px] font-semibold text-zinc-300">{mon}, {wd}</span>
                        </span>
                        <span className="min-w-0">
                            <span className={`block font-heading text-2xl font-extrabold leading-[1.05] tracking-[-0.03em] text-gray-950 dark:text-white ${wide ? 'md:text-5xl' : ''}`}>{e.title}</span>
                            <span className="mt-1.5 block text-[15px] text-gray-600 dark:text-zinc-400">
                                {isTrip(e) && e.city ? t('{place}, from {city}', { place: e.location, city: e.city }) : [e.location, e.city].filter(Boolean).join(', ')}
                            </span>
                        </span>
                    </span>
                    <span className={`mt-4 inline-flex h-12 items-center gap-1.5 rounded-full bg-gray-950 px-5 font-heading text-[15px] font-bold text-white transition-colors group-hover:bg-neon-green group-hover:text-black dark:bg-white dark:text-black ${wide ? 'md:mt-8' : ''}`}>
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

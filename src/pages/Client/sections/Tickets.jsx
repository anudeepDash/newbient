import React, { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import ChevronRight from '../../../icons/chevron-right';
import { cn } from '../../../lib/utils';
import { sizedImage } from '../../../lib/image';
import { Card, SegmentedTabs } from '../../../components/admin/ui';
import { lastWeek, round2, rupees, ticketHeadline, ticketHighlights, ticketPace, ticketSeries, ticketShare, ticketsOver } from '../../../lib/clientDashboard';
import { Empty, Heading, day, number } from '../parts';
import { RankBars } from '../charts';
import { Highlights, KeepCopy, ReportHero, ReportTitle, Series, Stats, block } from '../report';

const say = (one, many) => (n) => `${number(n)} ${n === 1 ? one : many}`;
const tickets = say('ticket', 'tickets');
const bookings = say('booking', 'bookings');
const perDay = (n) => number(n < 10 ? Math.round(n * 10) / 10 : Math.round(n));

/* The sales split one way at a time. */
const Splits = ({ event: e }) => {
    const over = ticketsOver(e);
    const split = (key, by = 'tickets') => {
        const list = e.splits?.[key] || [];
        const most = Math.max(0, ...list.map(r => r[by]));
        return list.map(r => ({ id: r.name, name: r.name, value: r[by], tag: most && r[by] === most ? 'Most' : '', hint: [r.hint, r.amount > 0 && rupees(r.amount)].filter(Boolean).join(' · ') }));
    };
    const sold = Math.max(0, ...e.tiers.map(t => t.sold));
    const lists = [
        { value: 'tier', label: 'Ticket type', rows: [...e.tiers].sort((a, b) => b.sold - a.sold).map((t, i) => ({
            id: `${t.name}-${i}`, name: t.name, value: t.sold, tag: !over && t.capacity > 0 && t.left === 0 ? 'Sold out' : sold && t.sold === sold ? 'Most' : '',
            hint: [t.capacity !== null ? `of ${number(t.capacity)}` : '', t.price ? `${rupees(t.price)} each` : 'free', t.revenue > 0 && `${rupees(t.revenue)} collected`].filter(Boolean).join(' · '),
        })) },
        { value: 'weekday', label: 'Day of the week', rows: split('weekday') },
        { value: 'time', label: 'Time of day', rows: split('time') },
        { value: 'size', label: 'Tickets per booking', rows: split('size', 'bookings'), say: bookings },
    ].filter(l => (l.value === 'tier' ? l.rows.length > 1 && sold > 0 : l.rows.filter(r => r.value > 0).length > 1));
    const [picked, setPicked] = useState('');
    if (!lists.length) return null;
    const at = lists.find(l => l.value === picked) || lists[0];
    return (
        <Card className={cn('p-5 sm:p-6', block)}>
            <h2 className="text-[18px] font-extrabold tracking-[-0.02em]">What sold, and when</h2>
            {lists.length > 1 && <div className="print-hidden -mx-5 mt-4 overflow-x-auto px-5 [scrollbar-width:none] sm:-mx-6 sm:px-6"><SegmentedTabs value={at.value} onChange={setPicked} items={lists} /></div>}
            {/* On paper every split is there, one after another. */}
            {lists.map(l => <div key={l.value} className={cn('mt-6', l !== at && 'hidden print:block')}><p className={cn('mb-3 text-[15px] font-bold', lists.length > 1 && 'hidden print:block')}>{l.label}</p><RankBars rows={l.rows} say={l.say || number} first={8} /></div>)}
        </Card>
    );
};

/* How fast it sells, and how fast it would have to, to scale. Not a forecast. */
const Pace = ({ pace: p }) => {
    const top = Math.max(p.now, p.need);
    return (
        <Card className={cn('p-5 sm:p-6', block)}>
            <h2 className="text-[18px] font-extrabold tracking-[-0.02em]">What it takes to sell out</h2>
            <p className="mt-1 text-[14px] text-gray-500 dark:text-zinc-400">{tickets(p.left)} left to sell in {say('day', 'days')(p.days)}.</p>
            {[['Sold a day, last 7 full days', p.now, 'bg-[#059669] dark:bg-[#16a34a]'], ['Needed a day to sell out', p.need, 'bg-gray-400 dark:bg-zinc-500']].map(([label, v, fill]) => (
                <div key={label} className="mt-5">
                    <p className="flex items-baseline justify-between gap-3"><span className="text-[14px] font-semibold">{label}</span><span className="text-[22px] font-extrabold tracking-[-0.02em]">{perDay(v)}</span></p>
                    <span aria-hidden="true" className="mt-1.5 block h-5"><span className={cn('block h-full rounded-r-[4px] [print-color-adjust:exact]', fill)} style={{ width: `${(v / top) * 100}%` }} /></span>
                </div>
            ))}
        </Card>
    );
};

const Rows = ({ title, hint, rows }) => (
    <Card className={cn('p-5 sm:p-6', block)}>
        <h2 className="text-[18px] font-extrabold tracking-[-0.02em]">{title}</h2>
        {hint && <p className="mt-1 text-[14px] text-gray-500 dark:text-zinc-400">{hint}</p>}
        <dl className="mt-2 divide-y divide-black/[0.06] dark:divide-white/[0.07]">
            {rows.map(r => <div key={r.id} className="flex items-baseline justify-between gap-4 py-3"><dt className="min-w-0 text-[15px] text-gray-600 dark:text-zinc-300">{r.label}{r.note && <span className="block break-words text-[14px] text-gray-500 dark:text-zinc-400">{r.note}</span>}</dt><dd className="shrink-0 text-[17px] font-extrabold tabular-nums">{r.value}</dd></div>)}
        </dl>
    </Card>
);

const OneEvent = ({ event: e, settlements }) => {
    const over = ticketsOver(e);
    const week = over ? null : lastWeek(e);
    const pace = ticketPace(e);
    const share = ticketShare(e);
    const stats = [
        e.revenue > 0 && { label: 'Collected', value: rupees(e.revenue) },
        !over && e.sold > 0 && { label: 'Sold today', value: number(e.soldToday) },
        week && { label: 'Sold in the last 7 full days', value: number(week.tickets), pct: week.change, good: 'up', than: 'the week before' },
        (over || !week) && e.bookings > 0 && { label: e.bookings === 1 ? 'Booking' : 'Bookings', value: number(e.bookings) },
        e.sold > 0 && e.revenue > 0 && { label: 'Average paid per ticket', value: rupees(Math.round(e.revenue / e.sold)) },
        over && e.bookings > 0 && e.sold > 0 && { label: 'Average tickets per booking', value: number(Math.round((e.sold / e.bookings) * 10) / 10) },
    ].filter(Boolean);
    const also = [
        week && e.bookings > 0 && { id: 'bookings', label: 'Bookings', value: number(e.bookings) },
        e.free > 0 && { id: 'free', label: 'Issued free', value: number(e.free) },
        !over && e.waiting > 0 && { id: 'waiting', label: 'Waiting for payment', value: number(e.waiting) },
        e.checkedIn > 0 && { id: 'in', label: 'Checked in at the gate', value: number(e.checkedIn) },
    ].filter(Boolean);
    const measures = [
        e.sold > 0 && { value: 'tickets', label: 'Tickets sold', say: tickets },
        e.revenue > 0 && { value: 'amount', label: 'Collected', say: rupees, money: true },
        e.bookings > 0 && { value: 'bookings', label: 'Bookings', say: bookings },
    ].filter(Boolean);
    const paid = round2(settlements.reduce((a, s) => a + (Number(s.amount) || 0), 0));
    const side = pace || also.length > 0 || settlements.length > 0;
    return (
        <div className="space-y-5">
            <ReportHero
                kicker={over ? 'The final count' : `Sales so far, ${day(e.today)}`}
                headline={ticketHeadline(e)}
                lit={share?.lit}
                caption={share?.kind === 'came'
                    ? <>Out of every 100 tickets, about <b className="font-extrabold text-white">{share.lit}</b> came through the gate.</>
                    : <>Out of every 100 tickets, about <b className="font-extrabold text-white">{share?.lit}</b> {share?.lit === 1 ? 'is' : 'are'} sold. There are {number(e.capacity)} in all.</>}
            />
            <Stats items={stats} />
            <Series measures={measures} read={(key) => ticketSeries(e, key)} />
            <Highlights items={ticketHighlights(e)} />
            <div className={cn('grid grid-cols-[minmax(0,1fr)] items-start gap-5', side && 'lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)] lg:[&>:only-child]:col-span-2')}>
                <Splits event={e} />
                {side && (
                    <div className="grid gap-5">
                        {pace && <Pace pace={pace} />}
                        {also.length > 0 && <Rows title="Also counted" rows={also} />}
                        {settlements.length > 0 && <Rows title="Paid to you" hint={`${rupees(paid)} so far, from all your events.`} rows={settlements.map(s => ({ id: s.id, label: day(s.date), note: [s.reference, s.note].filter(Boolean).join(' · '), value: rupees(s.amount) }))} />}
                    </div>
                )}
            </div>
        </div>
    );
};

const Tickets = ({ view }) => {
    const [params, setParams] = useSearchParams();
    const e = view.tickets.find(x => x.id === params.get('event')) || view.tickets.find(x => !ticketsOver(x)) || view.tickets[view.tickets.length - 1];
    if (!e) return <Empty icon="ticket" title="No events yet">Sales show here as soon as your event is on sale.</Empty>;
    const others = view.tickets.filter(x => x.id !== e.id).reverse();
    const open = (id) => { setParams({ event: id }); window.scrollTo({ top: 0 }); };
    return (
        <div className="space-y-6">
            <ReportTitle
                title={e.title}
                hint={[day(e.date), e.venue].filter(Boolean).join(' · ')}
                client={view.name}
                image={e.image && <img src={sizedImage(e.image, 320)} alt="" className="h-16 w-16 shrink-0 rounded-2xl object-cover sm:aspect-video sm:h-20 sm:w-auto" />}
                picker={others.length > 0 && { label: 'Event', value: e.id, onChange: open, options: view.tickets.map(x => ({ value: x.id, label: [x.title, day(x.date)].filter(Boolean).join(' · ') })) }}
            />
            <OneEvent key={e.id} event={e} settlements={view.me.billing ? view.settlements : []} />
            {!view.me.preview && e.sold + e.free > 0 && <KeepCopy canPrint />}
            {others.length > 0 && (
                <section className="print-hidden pt-2">
                    <Heading>Your other events</Heading>
                    <Card className="divide-y divide-black/[0.05] overflow-hidden dark:divide-white/[0.06]">
                        {others.map(x => (
                            <button key={x.id} type="button" onClick={() => open(x.id)} className="flex min-h-[4.75rem] w-full items-center gap-4 px-5 py-3 text-left transition-colors hover:bg-black/[0.02] dark:hover:bg-white/[0.03]">
                                <span className="min-w-0 flex-1"><span className="block break-words text-[16px] font-bold leading-snug">{x.title}</span><span className="block text-[14px] text-gray-500 dark:text-zinc-400">{day(x.date)}</span></span>
                                <span className="shrink-0 text-right"><span className="block text-[16px] font-extrabold tabular-nums">{tickets(x.sold)}</span>{x.revenue > 0 && <span className="block text-[14px] text-gray-500 dark:text-zinc-400">{rupees(x.revenue)}</span>}</span>
                                <ChevronRight size={18} className="shrink-0 text-gray-400" />
                            </button>
                        ))}
                    </Card>
                </section>
            )}
        </div>
    );
};

export default Tickets;

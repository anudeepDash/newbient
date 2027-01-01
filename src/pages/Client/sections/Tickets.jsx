import React, { useState } from 'react';
import { cn } from '../../../lib/utils';
import { sizedImage } from '../../../lib/image';
import { Card, Select } from '../../../components/admin/ui';
import { Meter } from '../../../components/admin/ticketing/kit';
import { fillDays, rupees } from '../../../lib/clientDashboard';
import { Big, Empty, Heading, day, number } from '../parts';
import { DayChart } from '../charts';

const Tickets = ({ view }) => {
    const today = new Date().toISOString().slice(0, 10);
    const [id, setId] = useState(() => (view.tickets.find(e => e.date >= today) || view.tickets[view.tickets.length - 1])?.id);
    const e = view.tickets.find(x => x.id === id) || view.tickets[0];
    if (!e) return <Empty icon="ticket" title="No events yet">Sales show here as soon as your event is on sale.</Empty>;
    const facts = [[number(e.soldToday), 'sold today'], e.checkedIn && [number(e.checkedIn), 'checked in'], e.free && [number(e.free), 'issued free'], e.waiting && [number(e.waiting), 'waiting for payment']].filter(Boolean);
    const settled = view.me.billing && view.settlements.length > 0;
    return (
        <div className="space-y-6">
            {view.tickets.length > 1 && <Select label="Event" value={e.id} onChange={setId} options={view.tickets.map(x => ({ value: x.id, label: `${x.title}${x.date ? ` · ${day(x.date)}` : ''}` }))} className="w-full sm:w-80" />}
            <Card className="flex flex-col gap-6 p-5 sm:p-7 lg:flex-row lg:gap-8">
                {e.image && <img src={sizedImage(e.image, 960)} alt="" className="aspect-video w-full shrink-0 self-start rounded-2xl object-cover lg:w-[28rem]" />}
                <div className="flex min-w-0 flex-1 flex-col">
                    <p className="text-[14px] font-semibold text-gray-500 dark:text-zinc-400">{[day(e.date), e.venue].filter(Boolean).join(' · ')}</p>
                    <h1 className="mt-0.5 break-words text-[26px] font-extrabold leading-tight tracking-[-0.03em] sm:text-[32px]">{e.title}</h1>
                    <div className="mt-5 grid grid-cols-2 gap-4">
                        <Big value={number(e.sold)} label={e.capacity ? `of ${number(e.capacity)} tickets sold` : 'tickets sold'} />
                        <Big value={rupees(e.revenue)} label="collected" />
                    </div>
                    {e.capacity ? <Meter segments={[{ value: e.sold, tone: 'green' }]} max={e.capacity} className="mt-5 h-2.5" label={`${e.sold} of ${e.capacity} tickets sold`} /> : null}
                    <div className="mt-auto flex flex-wrap gap-x-7 gap-y-2 pt-5">{facts.map(([n, label]) => <p key={label} className="text-[15px] text-gray-600 dark:text-zinc-300"><b className="font-extrabold text-gray-900 dark:text-white">{n}</b> {label}</p>)}</div>
                </div>
            </Card>
            {e.days.length > 1 && <Card className="p-5 sm:p-7"><h2 className="mb-7 text-[18px] font-extrabold tracking-[-0.02em]">Tickets sold each day</h2><DayChart points={fillDays(e.days, 'tickets')} say={(n) => `${number(n)} ${n === 1 ? 'ticket' : 'tickets'}`} label="Tickets sold each day" /></Card>}
            <div className={cn('grid items-start gap-6', e.tiers.length > 1 && settled && 'lg:grid-cols-2')}>
                {e.tiers.length > 1 && (
                    <section>
                        <Heading>By ticket type</Heading>
                        <Card className="divide-y divide-black/[0.05] px-5 dark:divide-white/[0.06]">
                            {e.tiers.map((t, i) => (
                                <div key={`${t.name}-${i}`} className="py-4">
                                    <p className="flex items-baseline justify-between gap-4"><span className="min-w-0 text-[15px] font-semibold">{t.name}</span><span className="shrink-0 text-[16px] font-bold tabular-nums">{rupees(t.revenue)}</span></p>
                                    {t.capacity ? <Meter segments={[{ value: t.sold, tone: 'green' }]} max={t.capacity} className="mt-2 h-2" label={`${t.sold} of ${t.capacity} sold`} /> : null}
                                    <p className="mt-1.5 text-[14px] text-gray-500 dark:text-zinc-400">{number(t.sold)}{t.capacity !== null ? ` of ${number(t.capacity)}` : ''} sold at {t.price ? rupees(t.price) : 'no charge'}</p>
                                </div>
                            ))}
                        </Card>
                    </section>
                )}
                {settled && (
                    <section>
                        <Heading>Paid to you</Heading>
                        <Card className="divide-y divide-black/[0.05] px-5 dark:divide-white/[0.06]">
                            {view.settlements.map(s => (
                                <div key={s.id} className="flex items-center justify-between gap-4 py-4">
                                    <span className="min-w-0"><span className="block text-[15px] font-semibold">{day(s.date)}</span>{(s.reference || s.note) && <span className="block break-words text-[14px] text-gray-500 dark:text-zinc-400">{[s.reference, s.note].filter(Boolean).join(' · ')}</span>}</span>
                                    <span className="shrink-0 text-[16px] font-bold tabular-nums">{rupees(s.amount)}</span>
                                </div>
                            ))}
                        </Card>
                    </section>
                )}
            </div>
        </div>
    );
};

export default Tickets;

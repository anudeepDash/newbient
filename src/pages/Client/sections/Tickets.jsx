import React, { useState } from 'react';
import { Card, Select } from '../../../components/admin/ui';
import { Meter } from '../../../components/admin/ticketing/kit';
import { fillDays, rupees } from '../../../lib/clientDashboard';
import { Big, DayBars, Empty, Heading, day, number } from '../parts';

const Tickets = ({ view }) => {
    const today = new Date().toISOString().slice(0, 10);
    const [id, setId] = useState(() => (view.tickets.find(e => e.date >= today) || view.tickets[view.tickets.length - 1])?.id);
    const e = view.tickets.find(x => x.id === id) || view.tickets[0];
    if (!e) return <Empty icon="ticket" title="No events yet">Sales show here as soon as your event is on sale.</Empty>;
    return (
        <div className="space-y-8">
            {view.tickets.length > 1 && <Select label="Event" value={e.id} onChange={setId} options={view.tickets.map(x => ({ value: x.id, label: `${x.title}${x.date ? ` · ${day(x.date)}` : ''}` }))} className="w-full" />}
            <Card className="p-5">
                <h1 className="text-[20px] font-extrabold tracking-tight">{e.title}</h1>
                <p className="text-[14px] text-gray-500 dark:text-zinc-400">{[day(e.date), e.venue].filter(Boolean).join(' · ')}</p>
                <div className="mt-5 grid grid-cols-2 gap-x-4 gap-y-5">
                    <Big value={number(e.sold)} label={e.capacity ? `of ${number(e.capacity)} sold` : 'tickets sold'} />
                    <Big value={rupees(e.revenue)} label="collected" />
                </div>
                {e.capacity ? <Meter segments={[{ value: e.sold, tone: 'orange' }]} max={e.capacity} className="mt-4 h-2.5" label={`${e.sold} of ${e.capacity} tickets sold`} /> : null}
                <p className="mt-4 text-[15px] text-gray-600 dark:text-zinc-300">
                    {[`${number(e.soldToday)} sold today`, e.free ? `${number(e.free)} issued free` : '', e.checkedIn ? `${number(e.checkedIn)} checked in` : '', e.waiting ? `${number(e.waiting)} waiting for payment` : ''].filter(Boolean).join(' · ')}
                </p>
            </Card>
            {e.days.length > 1 && (
                <section>
                    <Heading>Tickets sold each day</Heading>
                    <Card className="p-5"><DayBars data={fillDays(e.days, 'tickets')} label="Tickets sold" /></Card>
                </section>
            )}
            {e.tiers.length > 1 && (
                <section>
                    <Heading>By ticket type</Heading>
                    <Card className="divide-y divide-black/[0.05] px-5 dark:divide-white/[0.06]">
                        {e.tiers.map((t, i) => (
                            <div key={`${t.name}-${i}`} className="flex items-center justify-between gap-4 py-4">
                                <span className="min-w-0"><span className="block text-[15px] font-semibold">{t.name}</span><span className="block text-[14px] text-gray-500 dark:text-zinc-400">{number(t.sold)}{t.capacity !== null ? ` of ${number(t.capacity)}` : ''} sold</span></span>
                                <span className="shrink-0 text-[16px] font-bold tabular-nums">{rupees(t.revenue)}</span>
                            </div>
                        ))}
                    </Card>
                </section>
            )}
            {view.me.billing && view.settlements.length > 0 && (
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
    );
};

export default Tickets;

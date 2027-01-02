import React from 'react';
import { Link, useLocation } from 'react-router-dom';
import { format } from 'date-fns';
import Ticket from '../../icons/ticket';
import { cn } from '../../lib/utils';
import { appPath } from '../host';
import { SectionHeader } from '../pages/parts';
import { useT } from '../../i18n';

/*
 * The next seven days at a glance (homeRows.weekDays): green is a day you have
 * something on, amber is a day a task is due, a number is how many shows are on near
 * you. A tap opens that thing: your ticket, the campaign, or Explore on that day.
 */
const WeekStrip = ({ days, city, loading = false }) => {
    const t = useT();
    const from = useLocation();
    // While the lists load it keeps its place, so nothing below it jumps.
    if (!loading && !days.some(d => d.mine || d.due || d.count)) return null;
    const sheet = { backgroundLocation: from };
    return (
        <section data-tour="home-week" className="space-y-3">
            <SectionHeader title={days.some(d => d.mine || d.due) ? t('Your week') : city ? t('This week in {city}', { city }) : t('This week')} />
            <ol className="grid grid-cols-7 gap-1.5 sm:gap-2.5">
                {days.map((d, i) => {
                    const { mine, due, count } = d;
                    const to = mine ? (mine.pass ? appPath(`/p/${mine.pass.ref}`) : mine.show.to) : due ? appPath(`/c/${due.campaign.id}`) : count ? `${appPath('/explore')}?when=${d.key}` : null;
                    const says = mine ? mine.title : due ? t('{title}: task due', { title: due.title }) : count === 1 ? t('1 show') : count ? t('{n} shows', { n: count }) : t('Nothing on');
                    const body = (
                        <>
                            <span className={cn('text-[12px] font-semibold', mine || due ? 'opacity-80' : 'text-gray-600 dark:text-zinc-400')}>{i === 0 ? t('Today') : format(d.date, 'EEE')}</span>
                            <span className="font-heading text-[20px] font-extrabold leading-none tracking-[-0.03em] tabular-nums sm:text-[24px]">{format(d.date, 'd')}</span>
                            <span className={cn('flex h-4 items-center text-[11.5px] font-bold leading-none', !mine && !due && 'text-emerald-700 dark:text-neon-green')}>
                                {mine ? <Ticket size={15} /> : due ? t('Due') : count ? t('{n} on', { n: count }) : null}
                            </span>
                        </>
                    );
                    const cls = cn(
                        'flex h-[84px] flex-col items-center justify-center gap-1.5 rounded-2xl transition-transform duration-200 sm:h-24',
                        mine ? 'bg-neon-green text-black' : due ? 'bg-amber-400 text-black'
                            : count || loading ? 'bg-white/70 ring-1 ring-inset ring-black/[0.06] dark:bg-white/[0.06] dark:ring-white/[0.1]' : 'opacity-45',
                        to && 'active:scale-95'
                    );
                    return (
                        <li key={d.key}>
                            {to ? <Link to={to} state={mine || due ? sheet : undefined} aria-label={`${format(d.date, 'EEEE d MMMM')}: ${says}`} style={{ WebkitTapHighlightColor: 'transparent' }} className={cls}>{body}</Link>
                                : <div className={cls}>{body}</div>}
                        </li>
                    );
                })}
            </ol>
        </section>
    );
};

export default WeekStrip;

import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { format } from 'date-fns';
import CalendarPlus from '../../icons/calendar-plus';
import { cn } from '../../lib/utils';
import { useT } from '../../i18n';
import { planOf } from '../ask/localAnswer';
import { icsHref } from '../ask/askCalendar';
import { Perf, Pic } from '../ask/AskParts';
import { CARD, FILL, GREEN, HEAD, SUB, linkOf, rupees } from '../ask/askLook';
import { sharePlan } from './sharePlan';
import SavePlan from './SavePlan';

/*
 * A plan stop by stop, with what it adds up to: in an Ask Newbi answer, and on the
 * plan's own page (./PlanPage) when a friend opens the link.
 *   titled: the page's headline already names the day
 */

const TAP = { WebkitTapHighlightColor: 'transparent' };

const PlanView = ({ cards, people = 0, titled = false }) => {
    const t = useT();
    const plan = useMemo(() => planOf(t, cards), [t, cards]);
    const [shared, setShared] = useState(false);
    const share = async () => {
        if (await sharePlan(t, plan) !== 'copied') return;
        setShared(true);
        setTimeout(() => setShared(false), 2200);
    };
    const count = cards.length;
    const group = people > 1 ? people : 0;
    const ics = useMemo(() => icsHref(cards.map(c => c.thing)), [cards]);
    return (
        <>
            <div className="flex shrink-0 flex-col gap-3.5">
                {plan.days.map(day => (
                    <React.Fragment key={day.key}>
                        {day.date && !(titled && plan.days.length === 1) && <h3 className={cn(HEAD, 'text-[18px] leading-[22px]')}>{format(day.date, 'EEEE d MMMM')}</h3>}
                        <ol className="flex flex-col">
                            {day.stops.map(({ card, time, ap, gap }) => (
                                <li key={card.thing.key}>
                                    <Link {...linkOf(card.thing)} style={TAP} className="grid grid-cols-[46px_minmax(0,1fr)_96px] items-start gap-x-3 min-[390px]:grid-cols-[46px_minmax(0,1fr)_112px]">
                                        <span className="block text-right">
                                            <span className={cn(HEAD, 'block text-[20px] leading-[22px]')}>{time || '–'}</span>
                                            {ap && <span className={cn('block text-[12px] font-bold leading-[14px]', GREEN)}>{ap}</span>}
                                        </span>
                                        <span className="block min-w-0">
                                            <span className={cn(HEAD, 'block text-[17px] leading-[21px]')}>{card.thing.title}</span>
                                            <span className={cn('mt-1 block text-[13px] leading-[18px]', SUB)}>{[card.thing.venue, card.thing.free ? t('Free') : card.thing.price ? rupees(card.thing.price) : null].filter(Boolean).join(' · ')}</span>
                                            {card.why && <span className={cn('mt-0.5 block text-[13px] font-semibold leading-[18px]', GREEN)}>{card.why}</span>}
                                        </span>
                                        <Pic thing={card.thing} radius={12} width={480} />
                                    </Link>
                                    {gap && (
                                        <p className={cn('my-3 flex items-center gap-2.5 text-[12px] leading-4', SUB)}>
                                            <span className="flex-1 border-t-2 border-dashed border-black/20 dark:border-white/20" />{gap}<span className="flex-1 border-t-2 border-dashed border-black/20 dark:border-white/20" />
                                        </p>
                                    )}
                                    {!gap && <div className="h-3.5" />}
                                </li>
                            ))}
                        </ol>
                    </React.Fragment>
                ))}
            </div>
            <section aria-label={t('What it costs')} className={cn('relative shrink-0 overflow-hidden rounded-[22px] px-4 py-3', CARD)}>
                {plan.bill.map(b => (
                    <p key={b.key} className={cn('flex items-baseline gap-2 text-[14px] leading-[26px]', SUB)}>
                        <span className="min-w-0 truncate">{b.title}</span>
                        <span aria-hidden="true" className="min-w-[16px] flex-1 -translate-y-[5px] border-b-2 border-dotted border-black/20 dark:border-white/20" />
                        <span className="shrink-0 font-semibold tabular-nums text-gray-900 dark:text-white">{b.label}</span>
                    </p>
                ))}
                <Perf className="-mx-4 mt-2.5" />
                <div className="flex items-center justify-between gap-3 pt-3">
                    <p className={cn('text-[12px] leading-4', SUB)}>
                        {count === 1 ? t('Per person') : count === 2 ? t('Both, per person') : t('All {n}, per person', { n: count })}
                        <span className={cn(HEAD, 'block text-[24px] leading-7 text-gray-900 dark:text-white')}>{plan.total ? t('From {amount}', { amount: rupees(plan.total) }) : t('Free')}</span>
                        {group > 0 && plan.total > 0 && <span className="block font-semibold text-gray-900 dark:text-white">{t('{amount} for the {n} of you', { amount: rupees(plan.total * group), n: group })}</span>}
                        {plan.open > 0 && t('Plus the ones without a price here')}
                    </p>
                    <button type="button" onClick={share} style={TAP} className="flex min-h-[44px] shrink-0 items-center rounded-full bg-neon-green px-5 text-[14px] font-bold text-black transition-transform active:scale-[0.97]">
                        {shared ? t('Copied') : t('Share plan')}
                    </button>
                </div>
                <SavePlan cards={cards} />
                {ics && (
                    <a href={ics} download="newbi-plan.ics" style={TAP} className={cn('mt-3 flex min-h-[44px] items-center justify-center gap-2 rounded-full text-[14px] font-bold', FILL)}>
                        <CalendarPlus size={17} />{count === 1 ? t('Add to my calendar') : t('Add all {n} to my calendar', { n: count })}
                    </a>
                )}
            </section>
        </>
    );
};

export default PlanView;

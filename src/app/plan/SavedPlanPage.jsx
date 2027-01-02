import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { format } from 'date-fns';
import CalendarPlus from '../../icons/calendar-plus';
import Check from '../../icons/check';
import Plus from '../../icons/plus';
import Users from '../../icons/users';
import X from '../../icons/x';
import { Button, WhatsAppLogo } from '../../components/app';
import { askConfirm } from '../../components/ui/askConfirm';
import { useStore as useLegacyStore } from '../../lib/store.js';
import { useAppStore } from '../../lib/store/appStore';
import { byDay, inOrder, mapOf } from '../../lib/planStops';
import { plansApi } from '../../lib/showsApi';
import { cn } from '../../lib/utils';
import useDynamicMeta from '../../hooks/useDynamicMeta';
import { useStableLocation } from '../../hooks/useStableLocation';
import { useT } from '../../i18n';
import { icsHref } from '../ask/askCalendar';
import { Perf, Pic } from '../ask/AskParts';
import { CARD, GREEN, HEAD, SUB, rupees } from '../ask/askLook';
import { INTENTS, useAuthGate, useResumeIntent } from '../auth/AuthGate';
import { shareLink } from '../community/communityParts';
import { HAIR, Row, TEXT_LINK } from '../creator/home/plain';
import { useHomeItems } from '../home/useHomeItems';
import { APP_ORIGIN, appPath } from '../host';
import Headline from '../pages/Headline';
import { PageBody } from '../pages/PageHeader';
import { ExpandedMissing, ExpandedSkeleton } from '../pages/ExpandedCard';
import { clock } from '../tickets/eventDetails';
import { useAppContent } from '../useAppContent';
import AddShowSheet from './AddShowSheet';
import StopSheet from './StopSheet';
import { inviteText, timeOf, whenOf } from './planWords';
import { plansChanged } from './plansStore';

/*
 * /plans/:code: a plan people made (api/_lib/plans.js). The night stop by stop, shows with their
 * poster and your own stops as plain words; who's in; what it adds up to. Anyone with the link can
 * look. Once you tap "I'm in" you see names and can add stops. A plan joined to a squad has
 * everyone from it.
 */

// Newbi's sticker colours, one per person in turn (as on a squad's page).
const COLOURS = ['#FF4F8B', '#39FF14', '#FFD43B', '#00F0FF', '#A855F7'];
const TAP = { WebkitTapHighlightColor: 'transparent' };
const GRID = 'grid grid-cols-[50px_minmax(0,1fr)_96px] items-start gap-x-3 min-[390px]:grid-cols-[50px_minmax(0,1fr)_112px]';
const dayDate = (d) => new Date(`${d}T00:00:00`);
const toast = (msg, tone = 'error') => useLegacyStore.getState().addToast?.(msg, tone);

const Time = ({ time }) => {
    const [at, ap] = timeOf(time);
    return (
        <span className="block text-right">
            <span className={cn(HEAD, 'block text-[20px] leading-[22px]')}>{at || '–'}</span>
            {ap && <span className={cn('block text-[12px] font-bold leading-[14px]', GREEN)}>{ap}</span>}
        </span>
    );
};

const Stop = ({ stop, item, held, inIt, over, from, onEdit }) => {
    const t = useT();
    const by = stop.by ? t('Added by {name}', { name: stop.by }) : null;
    if (stop.type === 'own') {
        const map = mapOf(stop);
        return (
            <li className={GRID}>
                <Time time={stop.time} />
                <div className="col-span-2 flex items-start justify-between gap-3">
                    <div className="min-w-0">
                        <p className={cn(HEAD, 'break-words text-[17px] leading-[21px]')}>{stop.title}</p>
                        <p className={cn('mt-1 break-words text-[14px] leading-[19px]', SUB)}>
                            {stop.place || (map ? null : t('Place to be decided'))}
                            {map && <>{stop.place && ' · '}<a href={map} target="_blank" rel="noopener noreferrer" className={cn('font-semibold underline-offset-4 hover:underline', GREEN)}>{t('Map')}</a></>}
                            {stop.cost ? ` · ${t('about {amount}', { amount: rupees(stop.cost) })}` : ''}
                        </p>
                        {by && <p className={cn('mt-0.5 text-[13px] leading-[18px]', SUB)}>{by}</p>}
                    </div>
                    {onEdit && <button type="button" onClick={onEdit} aria-label={t('Change {name}', { name: stop.title })} style={TAP} className={cn('-my-3 flex min-h-11 shrink-0 items-center px-1 text-[14px] font-semibold', SUB)}>{t('Edit')}</button>}
                </div>
            </li>
        );
    }
    const price = item?.free ? t('Free') : item?.price ? rupees(item.price) : null;
    const body = (
        <>
            <Time time={stop.time} />
            <span className="block min-w-0">
                <span className={cn(HEAD, 'block break-words text-[17px] leading-[21px]')}>{stop.title}</span>
                <span className={cn('mt-1 block text-[14px] leading-[19px]', SUB)}>{stop.gone ? t('No longer listed. Check before you go.') : [stop.place, price].filter(Boolean).join(' · ')}</span>
                {by && <span className={cn('mt-0.5 block text-[13px] leading-[18px]', SUB)}>{by}</span>}
                {held ? <span className={cn('mt-1 flex items-center gap-1.5 text-[13px] font-semibold', GREEN)}><Check size={14} variant="line" strokeWidth={2.6} />{t('You have a ticket')}</span>
                    : inIt && !over && !stop.gone && <span className={cn('mt-1 block text-[13px] font-bold underline underline-offset-4', GREEN)}>{item?.free ? t('See the show') : t('Get your ticket')}</span>}
            </span>
            <Pic thing={{ title: stop.title, image: stop.image || item?.image }} radius={12} width={480} />
        </>
    );
    return (
        <li className="relative">
            {stop.gone ? <div className={GRID}>{body}</div> : <Link to={appPath(stop.path)} state={{ backgroundLocation: from }} style={TAP} className={GRID}>{body}</Link>}
            {/* On the poster's corner, with a full-size tap area around the small mark. */}
            {onEdit && <button type="button" onClick={onEdit} aria-label={t('Take out {name}', { name: stop.title })} style={TAP} className="absolute -right-2 -top-2 flex h-11 w-11 items-center justify-center"><span className="flex h-7 w-7 items-center justify-center rounded-full bg-black/70 text-white ring-1 ring-inset ring-white/25"><X size={14} /></span></button>}
        </li>
    );
};

const AddChip = ({ children, onClick }) => (
    <button type="button" onClick={onClick} style={TAP} className="inline-flex min-h-11 items-center gap-1.5 rounded-full bg-black/[0.05] px-4 text-[14px] font-bold transition-transform active:scale-[0.97] dark:bg-white/[0.08]">
        <Plus size={15} className={GREEN} />{children}
    </button>
);

const People = ({ plan, onRemove }) => {
    const t = useT();
    return (
        <section aria-label={t('Who’s in')}>
            <h2 className="font-heading text-[20px] font-extrabold tracking-[-0.02em]">{t('Who’s in')} <span className={cn('text-[15px] font-bold', SUB)}>{plan.count}</span></h2>
            <ul className="mt-2">
                {plan.people.map((m, i) => (
                    <li key={m.key} className="flex min-h-[54px] items-center gap-3.5">
                        <span aria-hidden="true" className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[11px] border-2 border-black font-heading text-[16px] font-extrabold text-black" style={{ background: COLOURS[i % COLOURS.length], rotate: i % 2 ? '4deg' : '-4deg' }}>{Array.from(m.name)[0]?.toUpperCase()}</span>
                        <span className="min-w-0 flex-1 truncate text-[16px] font-bold">{m.name}{m.you && <span className={cn('font-medium', SUB)}> ({t('you')})</span>}{m.maker && <span className={cn('font-medium', SUB)}> · {t('made this plan')}</span>}</span>
                        {plan.mine && !plan.over && !m.you && !m.viaSquad && <button type="button" onClick={() => onRemove(m)} aria-label={t('Remove {name}', { name: m.name })} className="flex h-11 w-11 items-center justify-center text-gray-500 dark:text-zinc-400"><X size={17} /></button>}
                    </li>
                ))}
            </ul>
            {plan.count === 1 && !plan.over && <p className={cn('text-[15px]', SUB)}>{t('Just you so far. Send the link to your group.')}</p>}
        </section>
    );
};

const SavedPlanPage = () => {
    const t = useT();
    const { code } = useParams();
    const navigate = useNavigate();
    const here = useLocation();
    const stable = useStableLocation();
    const uid = useAppStore(s => s.authUser?.uid) || null;
    const authReady = useAppStore(s => s.authReady);
    const passes = useAppStore(s => (s.authUser ? s.passes : null));
    const { run } = useAuthGate();
    useAppContent();
    const { items, loaded } = useHomeItems(stable);
    const [data, setData] = useState(null); // { plan } | { error, code }
    const [busy, setBusy] = useState('');
    const [adding, setAdding] = useState(null); // { idea } | { stop } | 'show'

    const load = useCallback(async () => {
        const r = await plansApi('view', null, { method: 'GET', query: { code } });
        // A plan already on screen stays when a later look fails, unless it has really gone.
        setData(d => (r.ok ? r.data : d?.plan && r.code !== 'NOT_FOUND' ? d : { error: r.error, code: r.code }));
    }, [code]);
    // Again once we know who's looking, and when they come back from the chat or a show's page.
    useEffect(() => { if (authReady !== false) load(); }, [load, uid, authReady]);
    useEffect(() => {
        const again = () => { if (!document.hidden) load(); };
        document.addEventListener('visibilitychange', again);
        return () => document.removeEventListener('visibilitychange', again);
    }, [load]);

    const act = async (action, body = {}) => {
        if (busy) return false;
        setBusy(action);
        const r = await plansApi(action, { code, ...body });
        setBusy('');
        if (!r.ok) { toast(r.error); if (['NOT_FOUND', 'NOT_IN'].includes(r.code)) load(); return false; }
        if (r.data.plan) setData({ plan: r.data.plan });
        plansChanged();
        return true;
    };
    const join = () => act('join');
    useResumeIntent(INTENTS.planJoin, (p) => { if (p?.code === code) join(); });

    const plan = data?.plan;
    const when = plan ? whenOf(plan.stops) : '';
    useDynamicMeta({ page: 'saved-plan', ...(when ? { title: t('A plan for {when}', { when }) } : {}) });
    const held = useMemo(() => {
        const mine = (passes || []).filter(p => p.status !== 'revoked');
        return { ids: new Set(mine.map(p => p.event?.id).filter(Boolean)), titles: new Set(mine.map(p => String(p.event?.title || '').toLowerCase()).filter(Boolean)) };
    }, [passes]);
    const byKey = useMemo(() => new Map(items.map(i => [i.key, i])), [items]);

    if (!plan) {
        const retry = data && data.code !== 'NOT_FOUND';
        return (
            <PageBody>
                <div className="mx-auto max-w-2xl">
                    {!data ? <ExpandedSkeleton /> : (
                        <ExpandedMissing
                            title={retry ? t('Couldn’t open the plan') : t('This plan isn’t here')}
                            message={retry ? data.error : t('Everyone may have left, or the link is cut short.')}
                            action={retry ? <Button onClick={load}>{t('Try again')}</Button> : <Button to={appPath('/explore')}>{t('See what’s on')}</Button>}
                        />
                    )}
                </div>
            </PageBody>
        );
    }

    const itemOf = (s) => (s.type === 'show' ? byKey.get(`${s.kind === 'show' ? 'listing' : 'show'}:${s.ref}`) : null);
    const isHeld = (s) => s.type === 'show' && (held.ids.has(s.ref) || held.titles.has(s.title.toLowerCase()));
    const days = byDay(plan.stops);
    const can = plan.in && !plan.over;
    const link = `${APP_ORIGIN}/plans/${plan.code}`;
    const text = inviteText(t, { ...plan, stops: inOrder(plan.stops) });
    const bill = plan.stops.filter(s => !s.gone).map((s) => { const i = itemOf(s); return { key: s.id, title: s.title, own: s.type === 'own', amount: s.type === 'own' ? s.cost : i?.free ? 0 : i?.price || null }; }).filter(b => !b.own || b.amount);
    const total = bill.reduce((n, b) => n + (b.amount || 0), 0);
    const open = bill.filter(b => b.amount === null).length;
    const ics = plan.over ? '' : icsHref(plan.stops.filter(s => !s.gone).map(s => ({ key: `plan-${plan.code}-${s.id}`, title: s.title, when: dayDate(s.date), timeLabel: s.time ? clock(s.time) : null, venue: s.place, city: s.city, to: `/plans/${plan.code}` })));

    const leave = async () => {
        if (!(await askConfirm({ title: t('Leave this plan?'), body: plan.count === 1 ? t('You’re the only one in it, so the plan goes too.') : t('Your name comes off the list. What you added stays in the plan.'), confirmLabel: t('Leave'), cancelLabel: t('Stay') }))) return;
        if (await act('leave')) { if (plan.count === 1) navigate(appPath('/profile')); else load(); }
    };
    const remove = async (m) => {
        if (await askConfirm({ title: t('Remove {name}?', { name: m.name }), body: t('They won’t be able to join this plan again.'), confirmLabel: t('Remove'), cancelLabel: t('Keep'), danger: true })) act('remove', { member: m.key });
    };
    const takeOut = async (s) => {
        if (await askConfirm({ title: t('Take out {name}?', { name: s.title }), body: t('It goes from the plan for everyone.'), confirmLabel: t('Take out'), cancelLabel: t('Keep') })) { if (await act('drop', { id: s.id })) setAdding(null); }
    };
    const unlink = async () => {
        if (await askConfirm({ title: t('Separate the plan and the squad?'), body: t('Everyone stays in both. After that, joining or leaving one doesn’t change the other.'), confirmLabel: t('Separate'), cancelLabel: t('Keep together') })) act('unlink');
    };
    const editor = adding && adding !== 'show' ? adding : null;

    return (
        <PageBody>
            <div className="mx-auto flex max-w-2xl flex-col gap-8">
                <Headline before={plan.mine ? t('Your plan for') : plan.madeBy ? t('{name}’s plan for', { name: plan.madeBy }) : t('A plan for')} quiet={!plan.mine} word={when} />

                {plan.over ? <p className={cn('text-[16px]', SUB)}>{t('This one has happened. Hope it was a good night.')}</p> : !plan.in && (
                    <div className="space-y-3">
                        <p className="text-[16px] font-bold">{plan.count === 1 ? t('1 person is in') : t('{n} people are in', { n: plan.count })}</p>
                        {plan.full ? <p className={cn('text-[15px]', SUB)}>{t('This plan is full. You can make your own from any show.')}</p>
                            : <Button size="lg" className="w-full sm:w-auto sm:px-12" loading={busy === 'join'} onClick={() => run({ type: INTENTS.planJoin, payload: { code } }, join, { require: ['name'] })}>{t('I’m in')}</Button>}
                        <p className={cn('text-[14px]', SUB)}>{t('You’ll see who else is in, and they’ll see your first name.')}</p>
                    </div>
                )}

                <section aria-label={t('The plan')} className="space-y-5">
                    {days.map(day => (
                        <div key={day.date} className="space-y-4">
                            {days.length > 1 && <h2 className={cn(HEAD, 'text-[18px] leading-[22px]')}>{format(dayDate(day.date), 'EEEE d MMMM')}</h2>}
                            <ol className="space-y-5">
                                {day.stops.map(s => <Stop key={s.id} stop={s} item={itemOf(s)} held={isHeld(s)} inIt={plan.in} over={plan.over} from={here} onEdit={can && s.can && (s.type === 'own' || plan.stops.length > 1) ? () => (s.type === 'own' ? setAdding({ stop: s }) : takeOut(s)) : null} />)}
                            </ol>
                        </div>
                    ))}
                    {can && (
                        <div className="flex flex-wrap gap-2 sm:pl-[62px]">
                            {[t('Dinner'), t('Afterparty')].filter(x => !plan.stops.some(s => s.title.toLowerCase() === x.toLowerCase())).map(x => <AddChip key={x} onClick={() => setAdding({ idea: x })}>{x}</AddChip>)}
                            <AddChip onClick={() => setAdding('show')}>{t('Another show')}</AddChip>
                            <AddChip onClick={() => setAdding({ idea: '' })}>{t('Your own')}</AddChip>
                        </div>
                    )}
                </section>

                <section aria-label={t('What it costs')} className={cn('relative overflow-hidden rounded-[22px] px-4 py-4', CARD)}>
                    {bill.length > 0 && (
                        <>
                            {bill.map(b => (
                                <p key={b.key} className={cn('flex items-baseline gap-2 text-[14px] leading-[26px]', SUB)}>
                                    <span className="min-w-0 truncate">{b.title}</span>
                                    <span aria-hidden="true" className="min-w-[16px] flex-1 -translate-y-[5px] border-b-2 border-dotted border-black/20 dark:border-white/20" />
                                    <span className="shrink-0 font-semibold tabular-nums text-gray-900 dark:text-white">{b.amount === null ? (loaded ? t('See prices') : '…') : b.amount === 0 ? t('Free') : b.own ? t('about {amount}', { amount: rupees(b.amount) }) : rupees(b.amount)}</span>
                                </p>
                            ))}
                            <Perf className="-mx-4 my-3" />
                            <p className={cn('text-[13px] leading-4', SUB)}>
                                {t('Per person')}
                                <span className={cn(HEAD, 'block text-[24px] leading-8 text-gray-900 dark:text-white')}>{!loaded && open ? '…' : total ? t('From {amount}', { amount: rupees(total) }) : open ? t('See prices') : t('Free')}</span>
                                {loaded && total > 0 && open > 0 && t('Plus the ones without a price here')}
                            </p>
                        </>
                    )}
                    {!plan.over && (
                        <div className={cn('flex flex-col gap-2 sm:flex-row', bill.length > 0 && 'mt-4')}>
                            {plan.in && <Button href={`https://wa.me/?text=${encodeURIComponent(`${text}\n\n${link}`)}`} target="_blank" rel="noopener noreferrer" className="w-full shrink-0 sm:w-auto sm:flex-1"><WhatsAppLogo size={19} /> {t('Send on WhatsApp')}</Button>}
                            <Button variant="secondary" className="w-full shrink-0 sm:w-auto sm:flex-1" onClick={() => shareLink({ title: t('A plan for {when}', { when }), text, url: link })}>{t('Share the link')}</Button>
                        </div>
                    )}
                </section>

                {plan.in && <People plan={plan} onRemove={remove} />}

                {plan.in && (plan.squad || plan.canLink.length > 0 || ics) && (
                    <div className={HAIR}>
                        {ics && <Row icon={CalendarPlus} title={t('Add to my calendar')} href={ics} sameTab>{t('Every stop, with its time and place')}</Row>}
                        {plan.squad && <Row icon={Users} title={t('Your squad')} to={appPath(`/s/${plan.squad.code}`)} end={<button type="button" onClick={unlink} className={cn(TEXT_LINK, 'self-center !text-[14px]')}>{t('Separate')}</button>}>{t('Everyone in it is in this plan too')}</Row>}
                        {!plan.over && plan.canLink.map(q => <Row key={q.code} icon={Users} title={t('Bring in your squad')} onClick={() => act('link', { squad: q.code })}>{t('Everyone from your {title} squad joins this plan', { title: q.title })}</Row>)}
                    </div>
                )}

                {plan.in && !plan.over && (
                    <div>
                        <p className={cn('text-[14px]', SUB)}>{t('Anyone with the link can see the stops. Only people who are in see names.')}</p>
                        {!plan.viaSquad && !plan.squad && <button type="button" disabled={Boolean(busy)} onClick={leave} className={TEXT_LINK}>{t('Leave plan')}</button>}
                    </div>
                )}
            </div>

            {can && (
                <>
                    <StopSheet
                        open={Boolean(editor)} onClose={() => setAdding(null)} stop={editor?.stop} idea={editor?.idea} day={days[0]?.date} busy={['add', 'edit'].includes(busy)}
                        onSave={async (stop) => { if (await act(editor?.stop ? 'edit' : 'add', { id: editor?.stop?.id, stop })) setAdding(null); }}
                        onDrop={editor?.stop && plan.stops.length > 1 ? () => takeOut(editor.stop) : null}
                    />
                    <AddShowSheet open={adding === 'show'} onClose={() => setAdding(null)} items={items} plan={plan} busy={busy === 'add'} onPick={async (show) => { if (await act('add', { show })) setAdding(null); }} />
                </>
            )}
        </PageBody>
    );
};

export default SavedPlanPage;

import React, { useState } from 'react';
import { Button, WhatsAppLogo } from '../../../components/app';
import { accent } from '../../../components/admin/theme';
import { copyToClipboard } from '../../../lib/clipboard';
import { useStore as useLegacyStore } from '../../../lib/store.js';
import { cn } from '../../../lib/utils';
import { REFERRAL_TIERS, tierById, tierProgress } from '../../../lib/creator/referralTiers';
import { creatorPassId, handleOf } from '../format';
import { inviteUrl, shareInvite, whatsappShareUrl } from '../referral';
import { useT, t as tNow } from '../../../i18n';
import { sizedImage } from '../../../lib/image';
import { HAIR, Heading, MUTED, Nothing, TEXT_LINK, Words } from './plain';

/*
 * Referrals: how far your next tier is and the link that gets you there, the
 * board for this month and all time, and the creators who applied with your
 * link. Everything is worked out by the server (creator-referrals); only
 * approved referrals count. All of it is text and hairlines (plain.jsx).
 */

// Gold, silver and bronze, for the first three places.
const PLACE = {
    1: 'text-amber-600 dark:text-amber-300',
    2: 'text-zinc-500 dark:text-zinc-300',
    3: 'text-orange-700 dark:text-orange-400',
};

const PERIODS = [
    { id: 'month', label: 'This month' },
    { id: 'all', label: 'All time' },
];

const Avatar = ({ person, size = 40 }) => {
    const style = { width: size, height: size };
    return person.profilePicture
        ? <img src={sizedImage(person.profilePicture, 160)} alt="" referrerPolicy="no-referrer" loading="lazy" style={style} className="shrink-0 rounded-full object-cover" />
        : (
            <span aria-hidden="true" style={{ ...style, fontSize: Math.round(size * 0.38) }} className={cn('flex shrink-0 items-center justify-center rounded-full bg-black/[0.06] font-bold dark:bg-white/[0.1]', MUTED)}>
                {(person.name || handleOf(person.instagram) || '?').charAt(0).toUpperCase()}
            </span>
        );
};

const displayName = (p) => p.name || (handleOf(p.instagram) ? `@${handleOf(p.instagram)}` : tNow('Creator'));

/* ── Your tier and your link ────────────────────────────────────────── */

const Invite = ({ me, link }) => {
    const t = useT();
    const addToast = useLegacyStore(s => s.addToast);
    const { tier, next, toNext, ratio } = tierProgress(me.approved || 0);
    const copy = async () => {
        if (await copyToClipboard(link)) addToast?.(t('Invite link copied'), 'success');
    };
    const counts = [
        me.approved ? t('{n} approved', { n: me.approved }) : null,
        me.pending ? t('{n} in review', { n: me.pending }) : null,
    ].filter(Boolean).join(', ');
    return (
        <section className="space-y-5">
            <div className="space-y-2">
                <h2 className="text-balance font-heading text-[28px] font-extrabold leading-[1.08] tracking-[-0.035em] lg:text-[40px]">
                    {next
                        ? <>{toNext === 1 ? t('1 more creator to') : t('{n} more creators to', { n: toNext })} <span className={accent(next.tone).text}>{next.label}.</span></>
                        : t('You’ve reached the top tier.')}
                </h2>
                <p className={cn('max-w-xl text-[15px] leading-relaxed lg:text-[17px]', MUTED)}>
                    {next ? t('{reward}. A creator counts once they apply with your link and get approved.', { reward: t(next.reward) }) : t('Thank you for growing the community.')}
                </p>
            </div>
            {(tier || counts) && (
                <div className="max-w-xl space-y-2">
                    {next && (
                        <div role="progressbar" aria-label={t('Progress to {tier}', { tier: next.label })} aria-valuemin={tier?.min || 0} aria-valuemax={next.min} aria-valuenow={me.approved || 0} className="h-1.5 overflow-hidden rounded-full bg-black/[0.08] dark:bg-white/[0.12]">
                            <div className={cn('h-full rounded-full', accent(next.tone).dot)} style={{ width: `${Math.max(4, ratio * 100)}%` }} />
                        </div>
                    )}
                    <p className={cn('flex flex-wrap justify-between gap-x-4 text-[14px]', MUTED)}>
                        {tier && <span>{t('You’re a {tier}', { tier: tier.label })}</span>}
                        {counts && <span className="tabular-nums">{counts}</span>}
                    </p>
                </div>
            )}
            {link && (
                <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
                    <Button icon={WhatsAppLogo} href={whatsappShareUrl(link)} target="_blank" rel="noopener noreferrer">{t('Invite on WhatsApp')}</Button>
                    <span className="flex gap-x-6">
                        <button type="button" onClick={copy} className={TEXT_LINK}>{t('Copy link')}</button>
                        <button type="button" onClick={() => shareInvite(link, copy)} className={TEXT_LINK}>{t('Share')}</button>
                    </span>
                </div>
            )}
        </section>
    );
};

/* ── Tiers ──────────────────────────────────────────────────────────── */

const Tiers = ({ approved }) => {
    const t = useT();
    return (
        <section className="space-y-2">
            <Heading title={t('What you get')} />
            <ol className={HAIR}>
                {REFERRAL_TIERS.map(tr => {
                    const reached = approved >= tr.min;
                    return (
                        <li key={tr.id} className="flex items-baseline gap-4 py-3.5">
                            <span className={cn('w-8 shrink-0 font-heading text-[22px] font-extrabold leading-none tabular-nums tracking-[-0.03em]', reached ? accent(tr.tone).text : MUTED)}>{tr.min}</span>
                            <span className="min-w-0 flex-1">
                                <span className="block text-[16px] font-bold leading-snug">{tr.label}</span>
                                <span className={cn('block text-[14px] leading-snug', MUTED)}>{t(tr.reward)}</span>
                            </span>
                            {reached && <span className="shrink-0 text-[14px] font-semibold text-emerald-700 dark:text-neon-green">{t('Yours')}</span>}
                        </li>
                    );
                })}
            </ol>
            <p className={cn('pt-1 text-[13px] leading-relaxed', MUTED)}>
                {t('The number is how many approved creators it takes. Inviting yourself or a second account doesn’t count, and we can remove referrals that break the rules. Newbi points and partner vouchers for referrals are coming soon.')}
            </p>
        </section>
    );
};

/* ── Leaderboard ────────────────────────────────────────────────────── */

const BoardRow = ({ row, me }) => {
    const t = useT();
    const tier = tierById(row.tier);
    return (
        <li aria-current={me || undefined} className="flex items-center gap-3.5 py-3">
            <span className={cn('w-8 shrink-0 font-heading text-[22px] font-extrabold leading-none tabular-nums tracking-[-0.03em]', PLACE[row.rank] || MUTED)}>{row.rank}</span>
            <Avatar person={row} />
            <span className="min-w-0 flex-1">
                <span className={cn('block truncate text-[16px] font-bold leading-snug', me && 'text-emerald-700 dark:text-neon-green')}>{me ? t('You') : displayName(row)}</span>
                {tier && <span className={cn('block text-[13px]', MUTED)}>{tier.label}</span>}
            </span>
            <span className="shrink-0 font-heading text-[20px] font-extrabold tabular-nums tracking-[-0.03em]">{row.score}<span className="sr-only"> {t('approved')}</span></span>
        </li>
    );
};

const Leaderboard = ({ referrals, myUid }) => {
    const t = useT();
    const [period, setPeriod] = useState('month');
    const month = period === 'month';
    const rows = (month ? referrals.monthLeaderboard : referrals.leaderboard) || [];
    const mine = month ? referrals.me?.monthRow : referrals.me?.row;
    const meShown = rows.some(r => r.uid === myUid);

    return (
        <section className="space-y-1">
            <Heading title={t('Leaderboard')} note={month ? t('Approved creators who applied this month. Starts again on the 1st.') : t('Every approved creator so far.')} />
            <Words label={t('Leaderboard period')} items={PERIODS.map(p => ({ ...p, label: t(p.label) }))} value={period} onPick={setPeriod} />
            {rows.length ? (
                <ol className={HAIR}>
                    {rows.map(r => <BoardRow key={r.uid} row={r} me={r.uid === myUid} />)}
                    {!meShown && mine && <BoardRow row={mine} me />}
                </ol>
            ) : (
                <Nothing title={month ? t('Nobody on the board this month') : t('No approved referrals yet')}>{t('The first creator whose invite gets approved takes the top spot.')}</Nothing>
            )}
        </section>
    );
};

/* ── Your referrals ─────────────────────────────────────────────────── */

const referralState = (p) => {
    if (p.counts) return { text: tNow('Counts'), cls: 'font-semibold text-emerald-700 dark:text-neon-green' };
    if (p.voided) return { text: tNow('Doesn’t count'), cls: MUTED };
    if (!p.profileStatus || p.profileStatus === 'pending' || p.profileStatus === 'pending_verification') return { text: tNow('In review'), cls: MUTED };
    return { text: tNow('Not approved'), cls: MUTED };
};

const YourReferrals = ({ list }) => {
    const t = useT();
    return (
        <section className="space-y-2">
            <Heading title={t('Applied with your link')} />
            {list.length ? (
                <ul className={HAIR}>
                    {list.map(p => {
                        const state = referralState(p);
                        const handle = handleOf(p.instagram);
                        return (
                            <li key={p.uid} className="flex items-center gap-3.5 py-3">
                                <Avatar person={p} />
                                <div className="min-w-0 flex-1">
                                    <p className="truncate text-[16px] font-bold leading-snug">{displayName(p)}</p>
                                    {p.name && handle && <p className={cn('truncate text-[14px]', MUTED)}>@{handle}</p>}
                                </div>
                                <span className={cn('shrink-0 text-[14px]', state.cls)}>{state.text}</span>
                            </li>
                        );
                    })}
                </ul>
            ) : (
                <Nothing title={t('No one yet')}>{t('Send your link to two or three creators you know. They show up here as soon as they apply.')}</Nothing>
            )}
        </section>
    );
};

/* ── Page ───────────────────────────────────────────────────────────── */

const ReferralsTab = ({ creator, referrals }) => {
    if (!referrals) {
        return (
            <div className="space-y-5" aria-hidden="true">
                {['w-4/5 h-9', 'w-3/5 h-5', 'w-full h-24'].map(c => <div key={c} className={cn('animate-pulse rounded-xl bg-black/[0.05] dark:bg-white/[0.05]', c)} />)}
            </div>
        );
    }
    const me = referrals.me || { approved: 0, pending: 0 };
    return (
        <div className="space-y-10 lg:space-y-14">
            <Invite me={me} link={inviteUrl(creatorPassId(creator))} />
            <div className="grid grid-cols-1 gap-10 lg:grid-cols-2 lg:gap-16">
                <Leaderboard referrals={referrals} myUid={creator.uid || creator.id} />
                <div className="space-y-10 lg:space-y-14">
                    <YourReferrals list={referrals.list || []} />
                    <Tiers approved={me.approved || 0} />
                </div>
            </div>
        </div>
    );
};

export default ReferralsTab;

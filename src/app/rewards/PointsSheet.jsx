import React, { useState } from 'react';
import { format } from 'date-fns';
import Coins from '../../icons/coins';
import Flame from '../../icons/flame';
import Gift from '../../icons/gift';
import Target from '../../icons/target';
import UserPlus from '../../icons/user-plus';
import Zap from '../../icons/zap';
import Sparkles from '../../icons/sparkles';
import MessageCircle from '../../icons/message-circle';
import ShieldCheck from '../../icons/shield-check';
import Check from '../../icons/check';
import { Sheet } from '../../components/app';
import { cn } from '../../lib/utils';
import { useT } from '../../i18n';
import { ASK_POINTS, closePoints, DAILY_POINTS, STREAK_WEEK, streakState, todayWorth, useNbPoints, usePointsOpen, WEEK_BONUS, weekDone } from './useNbPoints';
import { useAskOn } from '../ask/askOn';
import { CAMPAIGN_POINTS, REFERRAL_POINTS } from '../../lib/pointsRules';

/*
 * NB points, opened from the top bar on any page: this week's streak with today's claim,
 * your balance, how to earn, what the points will buy (partner-brand vouchers, coming
 * soon), your last few earnings and the rules.
 */

/* The streak: the same orange as its card in Your move, with the week as seven days to tick off. */
const Week = ({ points, s }) => {
    const t = useT();
    const [error, setError] = useState('');
    const done = weekDone(s);
    const best = Number(points.streak?.best) || 0;
    const claim = async () => {
        setError('');
        const res = await points.claim();
        if (!res.ok) setError(res.error);
    };
    return (
        <div className="rounded-[1.75rem] bg-[#ff8f4a] p-5 text-black">
            <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                    <p className="font-heading text-[28px] font-extrabold leading-none tracking-[-0.035em]">{s.current ? t('{count}-day streak', { count: s.current }) : t('Start a streak')}</p>
                    <p className="mt-1.5 text-[14px] font-semibold text-black/75">{best > 1 ? t('Your best is {best} days', { best }) : t('Check in once a day')}</p>
                </div>
                <Flame size={56} variant="sticker" accent="#FFFFFF" className="-mr-1 -mt-2 shrink-0 rotate-6" />
            </div>
            <ol className="mt-4 grid grid-cols-7 gap-1.5" aria-label={t('{done} of {total} days this week', { done, total: STREAK_WEEK })}>
                {Array.from({ length: STREAK_WEEK }, (_, i) => {
                    const filled = i < done;
                    const today = !s.claimedToday && i === done;
                    return (
                        <li key={i} className={cn('mx-auto flex aspect-square w-full max-w-[44px] items-center justify-center rounded-full font-heading text-[15px] font-extrabold', filled ? 'bg-black text-white' : today ? 'bg-white ring-2 ring-black' : 'bg-black/[0.12]')}>
                            {filled ? <Check size={17} strokeWidth={3} /> : i === STREAK_WEEK - 1 ? <Gift size={18} /> : i + 1}
                        </li>
                    );
                })}
            </ol>
            {s.claimedToday
                ? <p role="status" className="mt-4 flex items-center gap-2 text-[15px] font-bold"><Check size={18} strokeWidth={3} className="shrink-0" />{t('Claimed today. Come back tomorrow.')}</p>
                : <button type="button" onClick={claim} disabled={points.claiming} className="mt-4 flex h-12 w-full items-center justify-center rounded-full bg-black font-heading text-[16px] font-bold text-white transition-transform active:scale-[0.98] disabled:opacity-60">{points.claiming ? t('Claiming…') : t('Claim +{points}', { points: todayWorth(s) })}</button>}
            {error && <p role="alert" className="mt-2 text-[14px] font-bold">{error}</p>}
        </div>
    );
};

/* The icon and the points line up with the title, so they stay put when the line under it wraps. */
const Row = ({ icon: Icon, title, text, value }) => (
    <li className="flex items-start gap-3 py-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-500/10 text-emerald-700 dark:bg-neon-green/10 dark:text-neon-green"><Icon size={18} /></span>
        <span className="min-w-0 flex-1">
            <span className="block text-[15px] font-bold leading-snug">{title}</span>
            {text && <span className="mt-0.5 block text-[13px] leading-snug text-gray-600 dark:text-zinc-400">{text}</span>}
        </span>
        {value && <span className="shrink-0 font-heading text-[15px] font-extrabold leading-snug tabular-nums text-emerald-700 dark:text-neon-green">{value}</span>}
    </li>
);

const Label = ({ children }) => <p className="pt-2 font-mono text-[10px] font-bold uppercase tracking-[0.2em] text-gray-600 dark:text-zinc-400">{children}</p>;

const PointsSheet = () => {
    const t = useT();
    const askOn = useAskOn();
    const open = usePointsOpen();
    const points = useNbPoints();
    const s = streakState(points.streak);
    return (
        <Sheet open={open && points.signedIn} onClose={closePoints} title={t('NB points')}>
            <div className="space-y-5">
                <Week points={points} s={s} />

                <p className="flex items-center gap-3">
                    <Coins size={44} variant="sticker" accent="#FACC15" className="shrink-0" />
                    <span className="font-heading text-[30px] font-extrabold leading-none tracking-[-0.03em] tabular-nums">{points.balance.toLocaleString('en-IN')}</span>
                    <span className="text-[15px] font-semibold text-gray-600 dark:text-zinc-400">{t('NB points')}</span>
                </p>

                <div>
                    <Label>{t('How to earn')}</Label>
                    <ul className="divide-y divide-black/[0.05] dark:divide-white/[0.06]">
                        <Row icon={Flame} title={t('Check in every day')} text={t('Once per day, India time. Miss a day and the streak starts again.')} value={`+${DAILY_POINTS}`} />
                        <Row icon={Sparkles} title={t('7 days in a row')} text={t('A bonus on every 7th day of your streak.')} value={`+${WEEK_BONUS}`} />
                        {askOn && <Row icon={MessageCircle} title={t('Ask Newbi something')} text={t('For your first question of the day.')} value={`+${ASK_POINTS}`} />}
                        <Row icon={Target} title={t('Finish a campaign')} text={t('When all your required posts are approved.')} value={`+${CAMPAIGN_POINTS}`} />
                        <Row icon={UserPlus} title={t('Bring a creator')} text={t('When someone who joined with your creator link is approved.')} value={`+${REFERRAL_POINTS}`} />
                        <Row icon={Zap} title={t('Become a Newbi creator')} text={t('Approved creators get their welcome points on their next check-in.')} />
                    </ul>
                </div>

                <div className="rounded-3xl border border-dashed border-emerald-500/30 bg-emerald-500/[0.05] p-4 dark:border-neon-green/25 dark:bg-neon-green/[0.04]">
                    <p className="flex flex-wrap items-center gap-2 text-[15px] font-extrabold">
                        <Gift size={17} className="text-emerald-600 dark:text-neon-green" /> {t('Vouchers from partner brands')}
                        <span className="rounded-full bg-black/[0.06] px-2 py-0.5 text-[10px] font-black uppercase tracking-wide text-gray-600 dark:bg-white/[0.1] dark:text-zinc-300">{t('Coming soon')}</span>
                    </p>
                    <p className="mt-1 text-[14px] text-gray-600 dark:text-zinc-400">{t('Soon you’ll swap your points for vouchers, concert perks and more. Every point you earn now counts.')}</p>
                </div>

                {points.recent.length > 0 && (
                    <div>
                        <Label>{t('Recent')}</Label>
                        <ul className="divide-y divide-black/[0.05] dark:divide-white/[0.06]">
                            {points.recent.map((r, i) => (
                                <li key={`${r.at}-${i}`} className="flex items-center gap-3 py-2.5 text-[14px]">
                                    <span className="min-w-0 flex-1">
                                        <span className="block font-bold">{t(String(r.reason || '').replace(/^Day \d+ streak$/, 'Daily check-in').replace(/^\d+ days in a row$/, 'Streak bonus'))}</span>
                                        {r.at && <span className="block text-[12px] text-gray-600 dark:text-zinc-400">{format(new Date(r.at), 'd MMM, h:mm a')}</span>}
                                    </span>
                                    <span className="shrink-0 font-heading font-extrabold tabular-nums text-emerald-700 dark:text-neon-green">{r.delta > 0 ? `+${r.delta}` : r.delta}</span>
                                </li>
                            ))}
                        </ul>
                    </div>
                )}

                <p className="flex items-start gap-2 text-[12px] leading-snug text-gray-600 dark:text-zinc-400">
                    <ShieldCheck size={14} className="mt-0.5 shrink-0" />
                    {t('NB points aren’t money. They can’t be cashed out, bought or moved to another account. One account per person.')}
                </p>
            </div>
        </Sheet>
    );
};

export default PointsSheet;

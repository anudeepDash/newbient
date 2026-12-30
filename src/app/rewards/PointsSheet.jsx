import React from 'react';
import { format } from 'date-fns';
import Coins from '../../icons/coins';
import Flame from '../../icons/flame';
import Gift from '../../icons/gift';
import Zap from '../../icons/zap';
import Sparkles from '../../icons/sparkles';
import ShieldCheck from '../../icons/shield-check';
import { Sheet } from '../../components/app';
import { useT } from '../../i18n';
import { DAILY_POINTS, WEEK_BONUS, streakState } from './useNbPoints';

/*
 * NB points, explained: your balance and best streak, how to earn, what the
 * points will buy (partner-brand vouchers, coming soon), the rules, and your
 * last few earnings. Read-only: nothing here spends or claims.
 */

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

const PointsSheet = ({ open, onClose, points }) => {
    const t = useT();
    const s = streakState(points.streak);
    const best = Number(points.streak?.best) || 0;
    return (
        <Sheet open={open} onClose={onClose} title={t('NB points')}>
            <div className="space-y-5">
                <div className="flex items-center gap-4 rounded-3xl bg-[#0b0d12] p-5 text-white dark:bg-white/[0.06] dark:ring-1 dark:ring-inset dark:ring-white/[0.1]">
                    <span className="flex h-14 w-14 shrink-0 items-center justify-center"><Coins size={46} variant="sticker" accent="#FACC15" /></span>
                    <div className="min-w-0 flex-1">
                        <p className="font-heading text-[30px] font-black leading-none tabular-nums">{points.balance.toLocaleString('en-IN')}</p>
                        <p className="mt-1 text-[13px] text-zinc-400">
                            {t('Streak: {current} days', { current: s.current })}{best > 1 ? ` · ${t('Best: {best}', { best })}` : ''}
                        </p>
                    </div>
                </div>

                <div>
                    <Label>{t('How to earn')}</Label>
                    <ul className="divide-y divide-black/[0.05] dark:divide-white/[0.06]">
                        <Row icon={Flame} title={t('Check in every day')} text={t('Once per day, India time. Miss a day and the streak starts again.')} value={`+${DAILY_POINTS}`} />
                        <Row icon={Sparkles} title={t('7 days in a row')} text={t('A bonus on every 7th day of your streak.')} value={`+${WEEK_BONUS}`} />
                        <Row icon={Zap} title={t('Become a Newbi creator')} text={t('Approved creators get their welcome points on their next check-in.')} />
                    </ul>
                    <p className="pt-1 text-[13px] text-gray-600 dark:text-zinc-400">{t('More ways to earn are on the way: events you attend, friends you bring and campaigns you finish.')}</p>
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

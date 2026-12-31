import React from 'react';
import { Link } from 'react-router-dom';
import ChevronRight from '../../icons/chevron-right';
import { byRarity, nextBadge } from '../../lib/creator/achievements';
import { useT } from '../../i18n';
import BadgeMedal from '../creator/badges/BadgeMedal';
import { FAMILY_GLOW, ProgressBar, Stage } from '../creator/badges/BadgeParts';
import { appPath } from '../host';

/* Your badges on Campus: your rarest three, how many you have, and the one you're closest to. Opens them all. */
const BadgesStrip = ({ badges }) => {
    const t = useT();
    if (!badges.length) return null;
    const earned = badges.filter(b => b.earned).sort(byRarity);
    const next = nextBadge(badges);
    return (
        <Link to={appPath('/campus/badges')} style={{ WebkitTapHighlightColor: 'transparent' }} className="block transition-transform duration-200 active:scale-[0.985]">
            <Stage family={earned[0]?.family} className="rounded-[2rem] text-white ring-1 ring-inset ring-white/[0.08]">
                <div className="flex flex-col gap-5 p-5 sm:flex-row sm:items-center sm:gap-8 sm:p-7">
                    <div className="flex items-center gap-4">
                        <span className="flex shrink-0 -space-x-5" aria-hidden="true">
                            {earned.slice(0, 3).map((b, i) => <span key={b.id} className="relative" style={{ zIndex: 3 - i }}><BadgeMedal badge={b} size={i ? 62 : 74} compact /></span>)}
                        </span>
                        <div className="min-w-0">
                            <h2 className="font-heading text-[22px] font-extrabold leading-none tracking-[-0.03em] lg:text-[26px]">{t('Your badges')}</h2>
                            <p className="mt-1.5 text-[14px] font-semibold text-zinc-400">{t('{n} of {total}', { n: earned.length, total: badges.length })}</p>
                        </div>
                    </div>
                    {next && (
                        <div className="flex min-w-0 flex-1 items-center gap-3 rounded-2xl bg-white/[0.07] p-3">
                            <BadgeMedal badge={next} size={42} compact />
                            <div className="min-w-0 flex-1 space-y-1.5">
                                <p className="text-[15px] font-extrabold leading-snug">{t('Next: {badge}', { badge: t(next.name) })}</p>
                                <p className="text-[13px] leading-snug text-zinc-400">{t(next.how)}</p>
                                {next.target > 1 && <ProgressBar ratio={next.ratio} glow={FAMILY_GLOW[next.family]} className="bg-white/[0.1]" />}
                            </div>
                            <ChevronRight size={18} className="shrink-0 text-zinc-400" />
                        </div>
                    )}
                </div>
            </Stage>
        </Link>
    );
};

export default BadgesStrip;

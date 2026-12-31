import React, { useRef } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { Button, Sheet } from '../../components/app';
import { BADGE_TIERS } from '../../lib/creator/achievements';
import { useT } from '../../i18n';
import BadgeMedal from '../creator/badges/BadgeMedal';
import { TiltMedal } from '../creator/badges/BadgeParts';
import { useFreshBadges } from '../creator/badges/BadgeUnlock';
import { appPath } from '../host';
import { cn } from '../../lib/utils';

/* A student badge, large, and the moment one is unlocked: Campus's bright block with the medal hanging off its edge. */

const BOX = { start: 'bg-neon-green', tasks: 'bg-[#ffd83d]', brands: 'bg-[#6fdcff]', shows: 'bg-[#ff5fa2]', rare: 'bg-[#b9a6ff]' };

const Block = ({ box, eyebrow, children }) => (
    <div className="relative">
        <div className={cn('h-44 px-5 pt-9 text-center text-black', box)}><p className="inline-block rounded-full bg-black px-3 py-1.5 text-[12px] font-bold leading-none text-white">{eyebrow}</p></div>
        <div className="-mt-28 flex justify-center">{children}</div>
    </div>
);
const Name = ({ badge, secret }) => {
    const t = useT();
    return (
        <>
            <h2 className="font-heading text-[32px] font-extrabold leading-[1.05] tracking-[-0.035em]">{secret ? t('It’s a secret') : t(badge.name)}</h2>
            <p className="mt-1.5 text-[13px] font-bold text-gray-600 dark:text-zinc-400">{[t(BADGE_TIERS[badge.tier].label), t(badge.familyLabel)].join(' · ')}</p>
        </>
    );
};

export const CampusBadgeSheet = ({ badge: current, onClose, actionFor }) => {
    const t = useT();
    // Keep the last badge while the sheet slides away.
    const last = useRef(current);
    if (current) last.current = current;
    const badge = current || last.current;
    const secret = badge?.secret && !badge?.earned;
    const action = badge && !badge.earned && !secret ? actionFor(badge) : null;
    return (
        <Sheet open={Boolean(current)} onClose={onClose} bleed width="sm" bodyClassName="p-0">
            {badge && (
                <div className="pb-[calc(1.5rem+env(safe-area-inset-bottom))]">
                    <Block box={badge.earned ? BOX[badge.set] : 'bg-zinc-300 dark:bg-zinc-600'} eyebrow={badge.earned ? t('You have it') : t('Not yet')}><TiltMedal badge={badge} size={180} /></Block>
                    <div className="space-y-5 px-6 pt-4 text-center">
                        <div><Name badge={badge} secret={secret} /></div>
                        <p className="mx-auto max-w-xs text-[16px] leading-snug text-gray-700 dark:text-zinc-300">{badge.earned ? t(badge.flavor) : secret ? t('Nobody knows how to get this one until they do.') : t(badge.how)}</p>
                        {!badge.earned && !secret && badge.target > 1 && (
                            <div className="mx-auto max-w-xs">
                                <div className="h-3 overflow-hidden rounded-full bg-black/[0.08] dark:bg-white/[0.12]"><span className={cn('block h-full rounded-full', BOX[badge.set])} style={{ width: `${Math.max(4, Math.round(badge.ratio * 100))}%` }} /></div>
                                <p className="mt-2 text-[14px] font-bold tabular-nums">{t('{n} of {total}', { n: badge.value, total: badge.target })}</p>
                            </div>
                        )}
                        {action && <Button size="lg" className="w-full" icon={action.icon} onClick={action.onClick}>{t(action.label)}</Button>}
                    </div>
                </div>
            )}
        </Sheet>
    );
};

export const CampusBadgeUnlock = ({ uid, badges, ready }) => {
    const t = useT();
    const reduced = useReducedMotion();
    const { open, close, lead, rest, total } = useFreshBadges({ uid, badges, ready });
    return (
        <Sheet open={open} onClose={close} bleed width="sm" bodyClassName="p-0">
            {lead && (
                <div className="pb-[calc(1.5rem+env(safe-area-inset-bottom))]">
                    <Block box={BOX[lead.set]} eyebrow={total === 1 ? t('New badge') : t('{n} new badges', { n: total })}>
                        <motion.div initial={reduced ? false : { scale: 0.2, rotate: -200, opacity: 0 }} animate={{ scale: 1, rotate: 0, opacity: 1 }} transition={{ type: 'spring', stiffness: 170, damping: 14, delay: 0.1 }}>
                            <BadgeMedal badge={lead} size={180} />
                        </motion.div>
                    </Block>
                    <div className="space-y-5 px-6 pt-4 text-center">
                        <div><Name badge={lead} /></div>
                        <p className="mx-auto max-w-xs text-[16px] leading-snug text-gray-700 dark:text-zinc-300">{t(lead.flavor)}</p>
                        {rest.length > 0 && (
                            <div className="flex flex-wrap items-center justify-center gap-1.5">
                                {rest.map((b, i) => (
                                    <motion.span key={b.id} initial={reduced ? false : { scale: 0, y: 12 }} animate={{ scale: 1, y: 0 }} transition={{ type: 'spring', stiffness: 300, damping: 16, delay: 0.55 + i * 0.08 }}><BadgeMedal badge={b} size={44} compact /></motion.span>
                                ))}
                                {total > 7 && <span className="px-1 text-[14px] font-bold text-gray-600 dark:text-zinc-400">+{total - 7}</span>}
                            </div>
                        )}
                        <Button size="lg" className="w-full" to={appPath('/campus/badges')} onClick={close}>{t('See your badges')}</Button>
                    </div>
                </div>
            )}
        </Sheet>
    );
};

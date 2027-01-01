import React from 'react';
import { Link } from 'react-router-dom';
import ClipboardCheck from '../../icons/clipboard-check';
import PartyPopper from '../../icons/party-popper';
import RefreshCw from '../../icons/refresh-cw';
import Share2 from '../../icons/share-2';
import Zap from '../../icons/zap';
import { cn } from '../../lib/utils';
import { useT } from '../../i18n';
import ClaimCard, { useClaimMove, useRailStart } from '../rewards/ClaimCard';
import { shareLink } from '../community/communityParts';
import { appPath, landingUrl } from '../host';
import { saveNextTask } from './nextProgram';
import { niceDay } from './parts';

/*
 * Things to do on Campus, as the bright cards Home uses for "Your move": today's check-in
 * (rewards/ClaimCard) and open tasks first, then a few that are always there (campusRows.campusMoves).
 * `locked` is for someone not verified yet: what a task's button says, and it leads to verifying, then back to that task.
 */
const LOOK = {
    creator: { icon: Zap, box: 'bg-neon-green' },
    share: { icon: Share2, box: 'bg-[#6fdcff]' },
    fest: { icon: PartyPopper, box: 'bg-[#ff5fa2]' },
};

const CampusMoves = ({ moves, locked = '' }) => {
    const t = useT();
    const claim = useClaimMove();
    const rail = useRailStart([claim.show, ...moves.map(m => m.key)].join());
    const words = {
        creator: { big: t('Post for brands'), small: t('Passes, products and paid work for posting about shows.'), cta: t('Become a creator'), to: '/creator' },
        share: { big: t('Bring your class'), small: t('Send Campus to your group.'), cta: t('Share it'), onClick: () => shareLink({ title: t('Newbi Campus'), text: t('Student prices on shows, and tasks that earn points:'), url: landingUrl('/campus') }) },
        fest: { big: t('Got a fest coming?'), small: t('An artist, sponsors, registrations or help on the day.'), cta: t('Tell us'), to: '/campus/reach?who=fest' },
    };
    return (
        <section aria-label={t('Your move')} className="space-y-3">
            <h2 className="font-heading text-[22px] font-extrabold tracking-[-0.03em] lg:text-[28px]">{t('Your move')}</h2>
            <ul {...rail} className="-mx-4 flex snap-x gap-3 overflow-x-auto scroll-px-4 px-4 pb-1 [scrollbar-width:none] sm:-mx-6 sm:scroll-px-6 sm:px-6 lg:mx-0 lg:scroll-px-0 lg:px-0 [&::-webkit-scrollbar]:hidden">
                {claim.show && <li className="flex w-[66%] max-w-[250px] shrink-0 snap-start lg:w-auto lg:min-w-[210px] lg:flex-1"><ClaimCard move={claim} className="min-h-[148px]" /></li>}
                {moves.map((m) => {
                    const again = m.task?.mine?.status === 'again';
                    const look = m.task ? { icon: again ? RefreshCw : ClipboardCheck, box: again ? 'bg-[#ffb21f]' : 'bg-[#ffd83d]' } : LOOK[m.kind];
                    const w = m.task ? {
                        big: m.task.title,
                        small: again ? t('Sent back. See what to fix.') : [m.task.points > 0 ? t('+{n} NB points', { n: m.task.points }) : m.task.extra, t('ends {date}', { date: niceDay(m.task.ends) })].filter(Boolean).join(' · '),
                        cta: locked || (again ? t('Fix it') : t('Do it')), to: locked ? '/campus/verify' : `/campus?task=${m.task.id}`, onClick: locked ? () => saveNextTask(m.task) : undefined,
                    } : words[m.kind];
                    const body = (
                        <>
                            <look.icon size={64} variant="sticker" accent="#FFFFFF" className="pointer-events-none absolute -bottom-2.5 -right-1.5 -rotate-6" />
                            <span className="line-clamp-3 font-heading text-[19px] font-extrabold leading-[1.1] tracking-[-0.03em]">{w.big}</span>
                            <span className="mb-3 mt-1 line-clamp-2 text-[13px] font-semibold leading-snug text-black/75">{w.small}</span>
                            <span className="mt-auto flex h-8 items-center self-start rounded-full bg-black px-3.5 text-[13px] font-bold text-white">{w.cta}</span>
                        </>
                    );
                    const cls = cn('relative flex min-h-[148px] w-full flex-col overflow-hidden rounded-[1.5rem] p-4 text-left text-black transition-transform duration-200 active:scale-[0.97]', look.box);
                    const tap = { WebkitTapHighlightColor: 'transparent' };
                    return (
                        <li key={m.key} className="flex w-[66%] max-w-[250px] shrink-0 snap-start lg:w-auto lg:min-w-[210px] lg:flex-1">
                            {w.to ? <Link to={appPath(w.to)} onClick={w.onClick} style={tap} className={cls}>{body}</Link> : <button type="button" onClick={w.onClick} style={tap} className={cls}>{body}</button>}
                        </li>
                    );
                })}
            </ul>
        </section>
    );
};

export default CampusMoves;

import React from 'react';
import { Link } from 'react-router-dom';
import { SmoothImage } from '../../../components/app';
import { brandThumb } from '../../../lib/brandThumbs';
import { sizedImage } from '../../../lib/image';
import { cn } from '../../../lib/utils';
import { appPath } from '../../host';
import { SectionHeader } from '../../pages/parts';
import { useT } from '../../../i18n';
import { outreachStatus, useOutreachMine } from './useOutreachMine';

/*
 * "Your campaigns": the campaigns you applied to with an open form, as posters. A stamp says
 * where you stand, and three bars show how far along you are (applied, picked, posted). Each
 * opens your campaign page (groups, I've joined, posts, ticket, payout). Nothing when you have none.
 */

const PICKED = { step: 2, stamp: 'You’re in', line: 'Open it for your tasks and group.', look: 'bg-neon-green text-black' };
const STAGE = {
    applied: { step: 1, stamp: 'Applied', line: 'We’ll tell you when they pick.', look: 'bg-[#6fdcff] text-black' },
    shortlisted: PICKED,
    message_queued: PICKED,
    message_sent: PICKED,
    replied: PICKED,
    joined: { ...PICKED, line: 'You’re in the group. Next, your posts.' },
    posted: { step: 3, stamp: 'Posted', line: 'Your posts are in. Nice work.', look: 'bg-[#ffd83d] text-black' },
    paid: { step: 3, stamp: 'Paid', line: 'All done, and you’ve been paid.', look: 'bg-[#ff5fa2] text-black' },
    removed: { step: 0, stamp: 'Not this time', line: 'There are more openings to try.', look: 'bg-zinc-300 text-black' },
};
const STEPS = ['Applied', 'Picked', 'Posted'];

const CampaignPoster = ({ item }) => {
    const t = useT();
    const { path } = outreachStatus(item);
    const { step, stamp, line, look } = STAGE[item.status] || STAGE.applied;
    const src = item.image || brandThumb(item.title);
    const Box = path ? Link : 'div';
    return (
        <Box {...(path ? { to: appPath(path) } : {})} style={{ WebkitTapHighlightColor: 'transparent' }} className={cn('group block', path && 'transition-transform duration-200 active:scale-[0.98]', !step && 'opacity-70')}>
            <div className="relative">
                <div className="relative aspect-video overflow-hidden rounded-[1.5rem] bg-zinc-900 ring-1 ring-inset ring-black/[0.06] dark:ring-white/10">
                    <SmoothImage src={sizedImage(src, 960)} placeholder={sizedImage(src, 160)} alt="" whole className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.03]" />
                </div>
                {/* Stamped across the poster's bottom edge. */}
                <span className={cn('absolute -bottom-3 left-4 -rotate-3 rounded-xl border-2 border-black px-3 py-1.5 font-heading text-[16px] font-extrabold leading-none tracking-[-0.02em] shadow-[3px_3px_0_#000]', look)}>{t(stamp)}</span>
            </div>
            <h3 className="mt-6 line-clamp-2 font-heading text-[18px] font-extrabold leading-[1.15] tracking-[-0.03em]">{item.title}</h3>
            <p className="mt-1 text-[14px] leading-snug text-gray-600 dark:text-zinc-400">{t(line)}</p>
            {step > 0 && (
                <div role="img" aria-label={t('Step {n} of 3: {name}', { n: step, name: t(STEPS[step - 1]) })} className="mt-3 flex gap-1.5">
                    {STEPS.map((name, i) => <span key={name} className={cn('h-1.5 flex-1 rounded-full', i < step ? 'bg-emerald-500 dark:bg-neon-green' : 'bg-black/10 dark:bg-white/[0.12]')} />)}
                </div>
            )}
        </Box>
    );
};

const MyOutreachCampaigns = ({ title }) => {
    const t = useT();
    const heading = title || t('Your campaigns');
    const items = useOutreachMine();
    if (!items.length) return null;
    // Anything still going comes first; ones that didn't work out go last.
    const live = (i) => (i.status === 'removed' ? 2 : i.status === 'paid' ? 1 : 0);
    const sorted = [...items].sort((a, b) => live(a) - live(b));
    const one = sorted.length === 1;
    return (
        <section className="space-y-3" aria-label={heading}>
            <SectionHeader title={heading} />
            <ul className="-mx-4 flex snap-x gap-4 overflow-x-auto scroll-px-4 px-4 pb-1.5 [scrollbar-width:none] sm:mx-0 sm:scroll-px-0 sm:gap-6 sm:px-0 [&::-webkit-scrollbar]:hidden">
                {sorted.map(item => (
                    <li key={`${item.campaignId}_${item.appId}`} className={cn('shrink-0 snap-start sm:w-[320px]', one ? 'w-full' : 'w-[78%]')}><CampaignPoster item={item} /></li>
                ))}
            </ul>
        </section>
    );
};

export default MyOutreachCampaigns;

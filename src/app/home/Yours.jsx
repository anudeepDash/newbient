import React from 'react';
import { Link, useLocation } from 'react-router-dom';
import ChevronRight from '../../icons/chevron-right';
import QrCode from '../../icons/qr-code';
import { cn } from '../../lib/utils';
import { sizedImage } from '../../lib/image';
import { SmoothImage } from '../../components/app';
import { brandThumb } from '../../lib/brandThumbs';
import { appPath } from '../host';
import { ToneChip } from '../creator/ui';
import { outreachStatus } from '../creator/home/useOutreachMine';
import { venueLine } from '../passes/passParts';
import { dayKey } from '../explore/exploreItems';
import { GLASS, SectionHeader } from '../pages/parts';
import { dayText, passDayLine } from './homeRows';
import { useT } from '../../i18n';

/*
 * The top of Home once you have something here: your tickets, and for creators your
 * campaigns, each as a short list with your next move on the right. The full ticket
 * and the campaign open as a sheet over Home; You and Creator hold the full lists.
 */

const MAX = 3;

const Row = ({ to, state, image, title, lines, warn, end }) => {
    const body = (
        <>
            {/* The poster's own 16:9 shape, so its title isn't cut off; a square one is hung whole (SmoothImage). */}
            <span className="relative block aspect-video w-[92px] shrink-0 overflow-hidden rounded-xl bg-[#0b0d12] ring-1 ring-black/[0.06] dark:ring-white/[0.1] sm:w-[124px]">
                <SmoothImage src={sizedImage(image || brandThumb(title), 480)} placeholder={sizedImage(image || brandThumb(title), 160)} alt="" loading="lazy" whole className="h-full w-full object-cover" />
            </span>
            <span className="min-w-0 flex-1">
                <span className="line-clamp-2 text-[15px] font-bold leading-snug">{title}</span>
                {lines.filter(Boolean).map((line, i) => (
                    <span key={line} className={cn('block truncate text-[13px]', i === 0 && warn ? 'font-semibold text-amber-700 dark:text-amber-300' : 'text-gray-600 dark:text-zinc-400')}>{line}</span>
                ))}
            </span>
            {end}
        </>
    );
    const cls = 'flex min-h-[76px] items-center gap-3.5 py-2.5 text-left';
    return to
        ? <Link to={to} state={state} style={{ WebkitTapHighlightColor: 'transparent' }} className={cn(cls, 'transition-transform duration-200 active:scale-[0.985]')}>{body}</Link>
        : <div className={cls}>{body}</div>;
};

const Panel = ({ title, to, count, children }) => {
    const t = useT();
    return (
        <section className="min-w-0 space-y-3">
            <SectionHeader title={title} to={to} linkLabel={count > MAX ? t('All {n}', { n: count }) : 'See all'} />
            <div className={cn('divide-y divide-black/[0.06] rounded-[1.75rem] px-4 py-1.5 dark:divide-white/[0.08] sm:px-5', GLASS)}>{children}</div>
        </section>
    );
};

const Go = <ChevronRight size={18} className="shrink-0 text-gray-400" />;

/* more: the first one is already at the top of Home (Spotlight), so this is the rest. */
export const YourTickets = ({ rows, more = false }) => {
    const t = useT();
    const from = useLocation();
    if (!rows.length) return null;
    const when = (event, days) => passDayLine(event, days, t);
    return (
        <Panel title={more ? t('More tickets') : rows.length === 1 ? t('Your ticket') : t('Your tickets')} to={appPath('/profile')} count={rows.length}>
            {rows.slice(0, MAX).map(({ key, pass, show, title, days }) => {
                if (show) return <Row key={key} to={show.to} state={{ backgroundLocation: from }} image={show.image} title={title} lines={[when({ date: dayKey(show.when), time: show.timeLabel }, days), show.venue || show.city]} end={<ToneChip className="shrink-0">{t('Going')}</ToneChip>} />;
                const qr = pass.qr !== false && pass.mode !== 'rsvp' && pass.status === 'issued';
                // On the day (and the day before) the code is one obvious tap away.
                const end = pass.status === 'checked_in' ? <ToneChip tone="green" className="shrink-0">{t('Checked in')}</ToneChip>
                    : pass.status === 'pending' ? <ToneChip tone="amber" className="shrink-0">{t('Waiting')}</ToneChip>
                    : qr && days !== null && days <= 1 ? <span className="flex h-9 shrink-0 items-center gap-1.5 rounded-full bg-neon-green px-3.5 text-[13px] font-bold text-black"><QrCode size={15} /> {t('Show QR')}</span>
                    : Go;
                return <Row key={key} to={appPath(`/p/${pass.ref}`)} state={{ backgroundLocation: from }} image={pass.event?.image} title={title || t('Your pass')} lines={[when(pass.event || {}, days), venueLine(pass.event)]} end={end} />;
            })}
        </Panel>
    );
};

const campaignLine = (t, r) => {
    const n = r.tasks;
    if (r.turn === 'fix') return r.fixes === 1 ? t('Changes asked on 1 task') : t('Changes asked on {n} tasks', { n: r.fixes });
    if (r.turn === 'post') return n === 1 ? t('1 task to send') : t('{n} tasks to send', { n });
    if (r.turn === 'applied') return t('Applied. Waiting to hear back.');
    return r.inReview ? t('Sent. The team is checking it.') : t('You’re picked. Tasks open soon.');
};

export const YourCampaigns = ({ rows, more = false }) => {
    const t = useT();
    const from = useLocation();
    if (!rows.length) return null;
    return (
        <Panel title={more ? t('Your other campaigns') : t('Your campaigns')} to={appPath('/creator/deliverables')} count={rows.length}>
            {rows.slice(0, MAX).map((r) => {
                if (r.outreach) {
                    const { label, tone, path } = outreachStatus(r.outreach);
                    return <Row key={r.key} to={path ? appPath(path) : undefined} title={r.title} lines={[]} end={<ToneChip tone={tone} className="shrink-0">{t(label)}</ToneChip>} />;
                }
                const yours = r.turn === 'fix' || r.turn === 'post';
                const late = r.due && r.due.getTime() + 86400000 <= Date.now();
                return (
                    <Row
                        key={r.key}
                        to={appPath(`/c/${r.campaign.id}`)}
                        state={{ backgroundLocation: from }}
                        image={r.image}
                        title={r.title}
                        warn={r.turn === 'fix' || late}
                        lines={[campaignLine(t, r), yours && r.due ? (late ? t('Was due {date}', { date: dayText(r.due) }) : t('Due {date}', { date: dayText(r.due) })) : null]}
                        end={yours ? <span className="flex h-9 shrink-0 items-center rounded-full bg-neon-green px-3.5 text-[13px] font-bold text-black">{r.turn === 'fix' ? t('Fix it') : t('Send')}</span> : Go}
                    />
                );
            })}
        </Panel>
    );
};

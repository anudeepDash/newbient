import React, { useMemo } from 'react';
import Calendar from 'lucide-react/dist/esm/icons/calendar';
import Pin from 'lucide-react/dist/esm/icons/pin';
import Eye from 'lucide-react/dist/esm/icons/eye';
import EyeOff from 'lucide-react/dist/esm/icons/eye-off';
import ArrowUp from 'lucide-react/dist/esm/icons/arrow-up';
import ArrowDown from 'lucide-react/dist/esm/icons/arrow-down';
import { useStore } from '../../../lib/store';
import { cn } from '../../../lib/utils';
import { sizedImage } from '../../../lib/image';
import { exportSubtitle, fileDate } from '../../../lib/xlsx';
import { withoutTrips } from '../../../lib/ticketing';
import { Badge, Button, EmptyState } from '../ui';
import ExportMenu from '../ExportMenu';
import { Panel } from '../ticketing/kit';
import { eventDayKey, eventState, eventTimeOf, formatWhen, homeCardSource, to12h } from './eventModel';

/** Live events and cards that are on newbi.live's or the app's Upcoming, in list order (pinned first). */
export const homeListings = (events) => withoutTrips(events || []).filter(e => ['upcoming', 'today', 'tba'].includes(eventState(e))
    && e.listed !== false && (e.showOnSite !== false || e.showInApp !== false));

const spec = (rows) => ({
    filename: `events_${fileDate()}`,
    sheetName: 'Events',
    title: 'Events on the home pages',
    subtitle: exportSubtitle(rows.length, 'event'),
    rows,
    columns: [
        { header: 'Event', value: e => e.title || '' },
        { header: 'Date', value: e => eventDayKey(e.date) },
        { header: 'Starts', value: e => to12h(eventTimeOf(e)) },
        { header: 'Venue', value: e => e.location || '' },
        { header: 'City', value: e => e.city || '' },
        { header: 'Tickets', value: e => (e.isTicketed ? 'Yes' : '') },
        { header: 'Guestlist', value: e => (e.isGuestlistEnabled ? (e.guestlistMode === 'rsvp' ? 'RSVP' : 'QR passes') : '') },
        { header: 'On newbi.live', value: e => (e.showOnSite !== false ? 'Yes' : '') },
        { header: 'On app home', value: e => (e.showInApp !== false ? 'Yes' : '') },
    ],
});

const arrow = 'flex h-11 w-11 items-center justify-center rounded-xl text-gray-500 hover:bg-black/[0.05] hover:text-gray-900 disabled:opacity-30 dark:hover:bg-white/[0.08] dark:hover:text-white';

const HomeListings = ({ actions, onEdit }) => {
    const upcomingEvents = useStore(s => s.upcomingEvents);
    const hidden = useStore(s => s.siteSettings?.showUpcomingEvents === false);
    const rows = useMemo(() => homeListings(upcomingEvents), [upcomingEvents]);
    const { run, menu, busyId } = actions;

    // Swaps with the next one on this list, past anything in between that isn't on it.
    const move = (index, dir) => {
        const list = [...upcomingEvents];
        const i = list.findIndex(e => e.id === rows[index].id);
        const j = list.findIndex(e => e.id === rows[index + dir]?.id);
        if (i < 0 || j < 0) return;
        [list[i], list[j]] = [list[j], list[i]];
        run(rows[index].id, () => useStore.getState().updateUpcomingEventOrder(list));
    };
    const toggleSection = () => run('section', () => useStore.getState().toggleUpcomingSectionVisibility(!hidden),
        hidden ? 'Upcoming is showing on the website again.' : 'Upcoming is hidden on the website.');

    return (
        <div className="space-y-4">
            <Panel className={cn('flex flex-col gap-3 p-4 sm:flex-row sm:items-center', hidden && 'border-amber-500/30 bg-amber-500/[0.06] dark:border-amber-500/30 dark:bg-amber-500/[0.06]')}>
                <div className="min-w-0 flex-1">
                    <p className="text-[14px] font-bold">{hidden ? 'The Upcoming section is hidden on newbi.live' : 'What people see under Upcoming'}</p>
                    <p className="mt-0.5 text-[13px] text-gray-600 dark:text-zinc-300">
                        {hidden ? 'No events show on the website’s home page. The app still lists them.' : 'newbi.live shows the next three by date. Pinned events come first in the app, then this order.'}
                    </p>
                </div>
                <div className="flex shrink-0 gap-2">
                    <ExportMenu getSpec={() => spec(rows)} />
                    <Button variant={hidden ? 'accent' : 'secondary'} className="h-11 flex-1" onClick={toggleSection} disabled={busyId === 'section'}>
                        {hidden ? <><Eye size={14} /> Show it</> : <><EyeOff size={14} /> Hide on newbi.live</>}
                    </Button>
                </div>
            </Panel>
            <Panel className="overflow-hidden">
                {rows.length === 0 ? <EmptyState icon={Calendar} title="Nothing on the home pages" description="Turn on “newbi.live home” or “App home” when you edit an event or a ticket sale." /> : (
                    <ul className="divide-y divide-black/[0.05] dark:divide-white/[0.05]">
                        {rows.map((e, i) => {
                            const source = homeCardSource(e);
                            const image = e.hubImage || e.image;
                            // Pinned ones always sort above the rest, so a move across that line would do nothing.
                            const canMove = (dir) => !busyId && rows[i + dir] && Boolean(rows[i + dir].isPinned) === Boolean(e.isPinned);
                            return (
                                <li key={e.id} className={cn('flex items-center gap-1 px-2 py-2.5 sm:px-4', busyId === e.id && 'opacity-60')}>
                                    <button type="button" onClick={() => onEdit(e)} className="flex min-w-0 flex-1 items-center gap-3 text-left">
                                        <span className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-black/5 text-gray-400 dark:bg-white/5">
                                            {image ? <img src={sizedImage(image, 160)} alt="" loading="lazy" className="h-full w-full object-cover" /> : <Calendar size={18} />}
                                        </span>
                                        <span className="min-w-0">
                                            <span className="block truncate text-[15px] font-bold">{e.title || 'Untitled event'}</span>
                                            <span className="block truncate text-[12px] text-gray-500">{formatWhen(e, { year: false })}{e.location ? ` · ${e.location}` : ''}</span>
                                            <span className="mt-1 flex flex-wrap gap-1.5">
                                                {e.isPinned && <Badge tone="blue"><Pin size={10} /> Pinned</Badge>}
                                                {source && <Badge tone="teal">{source.label} card</Badge>}
                                                {e.showOnSite !== false && <Badge tone="gray">newbi.live</Badge>}
                                                {e.showInApp !== false && <Badge tone="gray">App home</Badge>}
                                            </span>
                                        </span>
                                    </button>
                                    <span className="flex shrink-0 flex-col sm:flex-row">
                                        <button type="button" className={arrow} onClick={() => move(i, -1)} disabled={!canMove(-1)} aria-label={`Move ${e.title} up`}><ArrowUp size={16} /></button>
                                        <button type="button" className={arrow} onClick={() => move(i, 1)} disabled={!canMove(1)} aria-label={`Move ${e.title} down`}><ArrowDown size={16} /></button>
                                    </span>
                                    {menu(e)}
                                </li>
                            );
                        })}
                    </ul>
                )}
            </Panel>
        </div>
    );
};

export default HomeListings;

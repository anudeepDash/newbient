import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import Table2 from '../../../icons/table-2';
import Target from '../../../icons/target';
import Ticket from '../../../icons/ticket';
import ChevronDown from '../../../icons/chevron-down';
import ExternalLink from '../../../icons/external-link';
import { cn } from '../../../lib/utils';
import ExportMenu from '../ExportMenu';
import { Badge, Button, EmptyState, SearchInput, SegmentedTabs } from '../ui';
import { ContactLinks, CopyChip, Panel } from './kit';
import OrdersPanel from './OrdersPanel';
import { ISSUED_KINDS, issuedSpec, issuedTotals } from './issued';

/*
 * An event's issued tickets, apart from its sales: ticket sheets, creator tickets, and
 * bookings that were free or had a coupon for more than 99% off. One row per name with
 * its total; the QRs behind it open underneath. "Free and coupon" is the orders list,
 * so those can be resent, cancelled or deleted like any order.
 */

const ICONS = { sheet: Table2, campaign: Target, free: Ticket };
const TONES = { sheet: 'blue', campaign: 'violet', free: 'orange' };
const plural = (n, one) => `${n} ${one}${n === 1 ? '' : 's'}`;

const Row = ({ row, canOpenCampaigns, onOpenOrder }) => {
    const [open, setOpen] = useState(false);
    const Icon = ICONS[row.source];
    return (
        <li className="px-3 py-3 sm:px-4">
            <button type="button" aria-expanded={open} onClick={() => setOpen(v => !v)} className="flex min-h-11 w-full items-center gap-3 text-left">
                <Icon size={18} className="hidden shrink-0 text-gray-400 sm:block" />
                <span className="min-w-0 flex-1">
                    <span className="flex flex-wrap items-center gap-1.5">
                        <span className="min-w-0 truncate text-[15px] font-bold">{row.name}</span>
                        <Badge tone={TONES[row.source]}>{ISSUED_KINDS[row.source]}</Badge>
                        {row.partner && <Badge tone="gray">Partner&rsquo;s ticket</Badge>}
                        {row.checkedIn > 0 && <Badge tone="green">{row.checkedIn === row.tickets ? 'In' : `${row.checkedIn} in`}</Badge>}
                    </span>
                    <span className="mt-0.5 block truncate text-[12px] text-gray-500 dark:text-zinc-400">{[row.from, row.tier].filter(Boolean).join(' · ')}</span>
                </span>
                <span className="shrink-0 text-right">
                    <span className="block text-[15px] font-extrabold tabular-nums">{plural(row.tickets, 'ticket')}</span>
                    {row.links.length > 1 && <span className="block text-[12px] text-gray-500 dark:text-zinc-400">on {row.links.length} QRs</span>}
                </span>
                <ChevronDown size={16} className={cn('shrink-0 text-gray-400 transition-transform', open && 'rotate-180')} />
            </button>
            {open && (
                <div className="mt-2 space-y-3 sm:pl-[30px]">
                    <ContactLinks phone={row.phone} email={row.email} />
                    <ul className="divide-y divide-black/[0.05] rounded-xl border border-black/[0.06] dark:divide-white/[0.05] dark:border-white/[0.08]">
                        {row.links.map((l, i) => (
                            <li key={l.code || i} className="flex min-h-11 flex-wrap items-center gap-2 px-3 py-1.5 text-[13px]">
                                <span className="font-semibold tabular-nums">{plural(l.count, 'ticket')}</span>
                                {l.in && <Badge tone="green">Checked in</Badge>}
                                <span className="ml-auto flex items-center gap-2">
                                    {l.url ? (
                                        <>
                                            <CopyChip text={l.url} label="Ticket link" prefix="Link" className="max-w-[210px]" />
                                            <a href={l.url} target="_blank" rel="noopener noreferrer" aria-label={`Open ${row.name}'s ticket ${i + 1}`} className="flex h-10 w-10 items-center justify-center text-gray-400 hover:text-gray-800 dark:hover:text-white"><ExternalLink size={15} /></a>
                                        </>
                                    ) : <span className="text-gray-500">Given in person</span>}
                                </span>
                            </li>
                        ))}
                    </ul>
                    {row.order && <Button variant="secondary" className="h-11" onClick={() => onOpenOrder(row.order.id)}>Open booking</Button>}
                    {row.campaignId && canOpenCampaigns && <Button as={Link} to={`/admin/campaigns/manage/${encodeURIComponent(row.campaignId)}?tab=tickets`} variant="secondary" className="h-11">Open campaign</Button>}
                </div>
            )}
        </li>
    );
};

const IssuedPanel = ({ event, rows, orders, allOrders, issued, initialFilter, canMakeSheet = false, canOpenCampaigns = false, onMakeSheet }) => {
    const [filter, setFilter] = useState(['sheet', 'campaign', 'free'].includes(initialFilter) ? initialFilter : 'all');
    const [openOrder, setOpenOrder] = useState(null);
    const [search, setSearch] = useState('');
    const totals = useMemo(() => issuedTotals(rows), [rows]);

    const visible = useMemo(() => {
        const q = search.trim().toLowerCase();
        return rows.filter(r => (filter === 'all' || r.source === filter)
            && (!q || [r.name, r.phone, r.email, r.from, r.tier, ...r.links.map(l => l.code)].some(v => String(v || '').toLowerCase().includes(q))));
    }, [rows, filter, search]);
    const shown = issuedTotals(visible).all;
    // Tickets from another platform, which don't take this sale's seats (so Overview leaves them out).
    const partner = rows.reduce((a, r) => a + r.tickets - r.seats, 0);
    // Cancelled free bookings are listed there too, so they can be brought back.
    const hasFree = orders.length > 0;
    const pick = (v) => { setOpenOrder(null); setFilter(v); };

    return (
        <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-3">
                <div className="mr-auto min-w-0">
                    <p className="text-[17px] font-extrabold tabular-nums">{plural(totals.all, 'ticket')} issued</p>
                    <p className="text-[13px] text-gray-500 dark:text-zinc-400">Free tickets, coupons over 99% off, ticket sheets and creator tickets. Not counted as sales.{partner > 0 ? ` ${partner} ${partner === 1 ? 'is a partner’s ticket, which doesn’t' : 'are partners’ tickets, which don’t'} use this sale’s seats.` : ''}</p>
                </div>
                <ExportMenu label="Download sheet" hint="A line per QR with its link, and a tab of totals" getSpec={() => issuedSpec(event, filter === 'free' ? rows.filter(r => r.source === 'free') : visible)} />
                {canMakeSheet && <Button variant="accent" className="h-11" onClick={onMakeSheet}><Table2 size={14} /> Make ticket sheet</Button>}
            </div>

            <div className="-mx-4 overflow-x-auto px-4 [scrollbar-width:none] sm:mx-0 sm:px-0 [&::-webkit-scrollbar]:hidden">
                <SegmentedTabs value={filter} onChange={pick} items={[
                    { value: 'all', label: 'All', count: totals.all },
                    { value: 'sheet', label: 'Ticket sheets', count: totals.sheet },
                    { value: 'campaign', label: 'Creator tickets', count: totals.campaign },
                    ...(hasFree || filter === 'free' ? [{ value: 'free', label: 'Free and coupon', count: totals.free }] : []),
                ]} />
            </div>

            {filter === 'free' ? (
                <OrdersPanel key={openOrder || 'free'} event={event} orders={orders} allOrders={allOrders} issued={issued} initialFilter="all" initialOpenId={openOrder} issuedOnly />
            ) : (
                <>
                    <SearchInput value={search} onChange={setSearch} placeholder="Name, phone, sheet, campaign or code" className="lg:w-96" />
                    {visible.length === 0 ? (
                        <Panel>
                            <EmptyState icon={Ticket} title={rows.length ? 'Nothing here' : 'No issued tickets yet'}
                                description={rows.length ? 'Try another filter or search.' : 'Ticket sheets, creator tickets and free bookings for this event show up here.'} />
                        </Panel>
                    ) : (
                        <Panel className="overflow-hidden">
                            <p className="border-b border-black/[0.05] px-4 py-2.5 text-[12px] font-semibold text-gray-500 dark:border-white/[0.05]">{plural(visible.length, 'name')} · {plural(shown, 'ticket')}</p>
                            <ul className="divide-y divide-black/[0.05] dark:divide-white/[0.05]">
                                {visible.map(r => <Row key={r.key} row={r} canOpenCampaigns={canOpenCampaigns} onOpenOrder={(id) => { setOpenOrder(id); setFilter('free'); }} />)}
                            </ul>
                        </Panel>
                    )}
                </>
            )}
        </div>
    );
};

export default IssuedPanel;

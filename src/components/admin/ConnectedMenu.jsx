import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import Target from 'lucide-react/dist/esm/icons/target';
import Ticket from 'lucide-react/dist/esm/icons/ticket';
import ListChecks from 'lucide-react/dist/esm/icons/list-checks';
import FileSpreadsheet from 'lucide-react/dist/esm/icons/file-spreadsheet';
import Scale from 'lucide-react/dist/esm/icons/scale';
import FileText from 'lucide-react/dist/esm/icons/file-text';
import Gift from 'lucide-react/dist/esm/icons/gift';
import Users from 'lucide-react/dist/esm/icons/users';
import ClipboardList from 'lucide-react/dist/esm/icons/clipboard-list';
import Radio from 'lucide-react/dist/esm/icons/radio';
import Receipt from 'lucide-react/dist/esm/icons/receipt';
import Link2 from 'lucide-react/dist/esm/icons/link-2';
import Unlink from 'lucide-react/dist/esm/icons/unlink';
import { useStore } from '../../lib/store';
import { useStoreSnapshot } from '../../hooks/useStoreSubscription';
import { useShallow } from 'zustand/react/shallow';
import { getAdminNav, getNavPages } from '../../constants/adminNavigation';
import { LINK_KINDS, connectedTo, linkChange, linkableKinds } from '../../lib/links';
import { isTrip } from '../../lib/ticketing';
import { cn } from '../../lib/utils';
import { Button, Menu, MenuItem, SearchInput } from './ui';
import Sheet from './Sheet';
import ThemedSelect from './ThemedSelect';
import { fieldCls } from './uploads/UploadKit';
import { inr } from './ticketing/format';

/*
 * The "Connected" button and its menu: everything that belongs with one campaign, event or document,
 * with a way to open each, link something that already exists, or start a new
 * one with these details carried over. The rules are in lib/links.js.
 */

const ICONS = {
    campaign: Target, event: Ticket, guestlist: ListChecks, proposal: FileSpreadsheet, contract: Scale, invoice: FileText,
    giveaway: Gift, gig: Users, form: ClipboardList, announcement: Radio, spend: Receipt,
};

const SAVE = {
    campaign: 'updateCampaign', guestlist: 'updateGuestlist', proposal: 'updateProposal', contract: 'updateAgreement', invoice: 'updateInvoice',
    giveaway: 'updateGiveaway', gig: 'updateVolunteerGig', form: 'updateForm', announcement: 'updateAnnouncement', spend: 'updateSpend',
};

/** Save a link, and show it at once: these lists are loaded once, not live. */
const apply = async ({ kind, id, updates }) => {
    await useStore.getState()[SAVE[kind]](id, updates);
    const key = LINK_KINDS[kind].store;
    useStore.setState(s => ({ [key]: (s[key] || []).map(x => (x.id === id ? { ...x, ...updates } : x)) }));
};

// What can be started from a campaign or an event with its details carried over.
const STARTERS = [
    { kind: 'event', label: 'Ticket sale', from: ['campaign'], to: '/admin/ticketing?new=sale' },
    { kind: 'event', label: 'Event without tickets', from: ['campaign'], to: '/admin/ticketing?new=event' },
    { kind: 'campaign', label: 'Creator campaign', from: ['event'], to: '/admin/campaigns/create?' },
    { kind: 'proposal', label: 'Proposal', from: ['campaign', 'event'], to: '/admin/create-proposal?' },
    { kind: 'contract', label: 'Contract', from: ['campaign', 'event'], to: '/admin/agreements/new?' },
    { kind: 'invoice', label: 'Invoice', from: ['campaign', 'event'], to: '/admin/create-invoice?' },
];

const nameOf = (kind, x) => LINK_KINDS[kind].title(x) || `Untitled ${LINK_KINDS[kind].label.toLowerCase()}`;

const LinkSheet = ({ open, onClose, kind, item, kinds, data, linkedKeys, onLink, busy }) => {
    const [target, setTarget] = useState(null);
    const [search, setSearch] = useState('');
    const canLink = (k) => (x) => !linkedKeys.has(`${k}:${x.id}`) && !(k === 'event' && isTrip(x)) && linkChange(kind, item, k, x);
    // Opens on the first kind that has something to link.
    const pick = !open ? null : kinds.includes(target) ? target : kinds.find(k => (data[LINK_KINDS[k].store] || []).some(canLink(k))) || kinds[0];
    const rows = useMemo(() => {
        if (!open || !pick) return [];
        const q = search.trim().toLowerCase();
        return (data[LINK_KINDS[pick].store] || [])
            .filter(canLink(pick))
            .filter(x => !q || `${LINK_KINDS[pick].title(x)} ${LINK_KINDS[pick].meta(x)}`.toLowerCase().includes(q))
            .slice(0, 60);
    }, [open, pick, search, data, linkedKeys, kind, item]); // eslint-disable-line react-hooks/exhaustive-deps
    return (
        <Sheet open={open} onClose={onClose} size="sm" title="Link something" subtitle={`To ${nameOf(kind, item)}`}>
            <div className="space-y-3">
                {kinds.length > 1 && (
                    <ThemedSelect className={cn(fieldCls, 'cursor-pointer')} value={pick} onChange={(e) => { setTarget(e.target.value); setSearch(''); }} aria-label="What to link">
                        {kinds.map(k => <option key={k} value={k}>{LINK_KINDS[k].plural}</option>)}
                    </ThemedSelect>
                )}
                <SearchInput value={search} onChange={setSearch} placeholder="Search by name" />
                {rows.length === 0 ? <p className="rounded-2xl bg-black/[0.03] p-4 text-[13px] text-gray-500 dark:bg-white/[0.04]">{search ? 'Nothing matches that.' : pick === 'campaign' && kind === 'event' ? 'Every campaign already has an event. Change it in the campaign’s editor.' : 'Nothing left to link here.'}</p> : (
                    <ul className="divide-y divide-black/[0.05] rounded-2xl border border-black/[0.06] dark:divide-white/[0.05] dark:border-white/[0.08]">
                        {rows.map(x => (
                            <li key={x.id}>
                                <button type="button" disabled={busy} onClick={() => onLink(pick, x)} className="flex min-h-14 w-full items-center gap-3 px-4 py-2.5 text-left hover:bg-black/[0.02] disabled:opacity-50 dark:hover:bg-white/[0.03]">
                                    <span className="min-w-0 flex-1">
                                        <span className="block truncate text-[14px] font-bold">{nameOf(pick, x)}</span>
                                        <span className="block truncate text-[12px] text-gray-500">{LINK_KINDS[pick].meta(x)}</span>
                                    </span>
                                    <Link2 size={15} className="shrink-0 text-gray-400" />
                                </button>
                            </li>
                        ))}
                    </ul>
                )}
            </div>
        </Sheet>
    );
};

const ConnectedMenu = ({ kind, item, canEdit = true, className, buttonClassName = 'h-11', compact = false }) => {
    const role = useStore(s => s.user?.role);
    const cards = useStore(s => s.maintenanceState?.features);
    const addToast = useStore(s => s.addToast);
    const [linking, setLinking] = useState(false);
    const [busy, setBusy] = useState(false);

    // Only what this person can open is loaded or shown.
    const allowed = useMemo(() => {
        const pages = new Set(getNavPages(getAdminNav(role, cards), { views: true }).map(p => p.id));
        return Object.keys(LINK_KINDS).filter(k => pages.has(LINK_KINDS[k].page));
    }, [role, cards]);
    useStoreSnapshot(allowed.map(k => LINK_KINDS[k].store));
    const lists = useStore(useShallow(s => allowed.map(k => s[LINK_KINDS[k].store])));
    const data = useMemo(() => Object.fromEntries(allowed.map((k, i) => [LINK_KINDS[k].store, lists[i] || []])), [allowed, lists]);
    const rows = useMemo(() => connectedTo(kind, item, data), [kind, item, data]);

    if (!item?.id) return null;
    const spends = rows.filter(r => r.kind === 'spend');
    const shown = rows.filter(r => r.kind !== 'spend');
    const linkedKeys = new Set(rows.filter(r => !r.via).map(r => `${r.kind}:${r.id}`));
    const kinds = linkableKinds(kind).filter(k => allowed.includes(k) && !(kind === 'campaign' && k === 'event' && item.eventId));
    const hub = kind === 'campaign' || kind === 'event';
    const starters = hub ? STARTERS.filter(s => s.from.includes(kind) && allowed.includes(s.kind) && !(s.kind === 'event' && item.eventId)) : [];
    const startUrl = (s) => `${s.to}${s.to.endsWith('?') ? '' : '&'}${kind}=${encodeURIComponent(item.id)}`;

    const save = async (change, done) => {
        if (!change || busy) return;
        setBusy(true);
        try {
            await apply(change);
            addToast(done, 'success');
            setLinking(false);
        } catch (e) {
            console.error(e);
            addToast('Check your connection and try again.', 'error', { title: 'Change not saved' });
        } finally {
            setBusy(false);
        }
    };

    if (!canEdit && rows.length === 0) return null;
    const count = shown.length + (spends.length ? 1 : 0);
    const divider = <div className="my-1 border-t border-black/[0.05] dark:border-white/[0.08]" />;
    const heading = (text) => <p className="px-3 pb-1 pt-2 text-[12px] font-bold text-gray-500 dark:text-zinc-400">{text}</p>;

    return (
        <>
            <Menu title="Connected" className={className} trigger={({ open, toggle }) => (
                <Button variant="secondary" className={buttonClassName} onClick={toggle} aria-haspopup="menu" aria-expanded={open} aria-label={`Connected${count ? `, ${count} linked` : ''}`}>
                    <Link2 size={14} /> <span className={compact ? 'hidden sm:inline' : undefined}>Connected</span>{count > 0 && <span className="tabular-nums text-gray-500 dark:text-zinc-400">{count}</span>}
                </Button>
            )}>
                <div className="sm:w-80">
                    {count === 0 && <p className="px-3 py-2.5 text-[13px] text-gray-500 dark:text-zinc-400">Nothing linked yet.</p>}
                    {shown.map(r => {
                        const name = nameOf(r.kind, r.item);
                        return (
                            <div key={`${r.kind}:${r.id}`} className="flex items-center">
                                <MenuItem as={Link} to={LINK_KINDS[r.kind].to(r.item)} icon={ICONS[r.kind]} className="min-w-0 flex-1"
                                    hint={[LINK_KINDS[r.kind].label, r.kind === 'event' ? null : LINK_KINDS[r.kind].meta(r.item), r.via].filter(Boolean).join(' · ')}>
                                    <span className="block truncate">{name}</span>
                                </MenuItem>
                                {canEdit && r.remove && (
                                    // Keeps the menu open, so the row is seen going away.
                                    <button type="button" disabled={busy} onClick={(e) => { e.stopPropagation(); save(r.remove, 'Link removed. Nothing was deleted.'); }} aria-label={`Unlink ${name}`} title="Unlink" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-gray-400 hover:bg-black/[0.05] hover:text-gray-900 disabled:opacity-40 dark:hover:bg-white/[0.08] dark:hover:text-white"><Unlink size={14} /></button>
                                )}
                            </div>
                        );
                    })}
                    {spends.length > 0 && (
                        <MenuItem as={Link} to={hub ? `/admin/spends?${kind}=${encodeURIComponent(item.id)}` : '/admin/spends'} icon={Receipt} hint={`${spends.length} ${spends.length === 1 ? 'spend' : 'spends'}`}>
                            {inr(spends.reduce((a, r) => a + (Number(r.item.amount) || 0), 0))} spent
                        </MenuItem>
                    )}
                    {canEdit && kinds.length > 0 && <>{divider}<MenuItem icon={Link2} onClick={() => setLinking(true)}>Link something that exists</MenuItem></>}
                    {canEdit && starters.length > 0 && (
                        <>
                            {divider}
                            {heading('Start a new one, details filled in')}
                            {starters.map(x => <MenuItem key={x.label} icon={ICONS[x.kind]} as={Link} to={startUrl(x)}>{x.label}</MenuItem>)}
                        </>
                    )}
                </div>
            </Menu>
            <LinkSheet open={linking} onClose={() => setLinking(false)} kind={kind} item={item} kinds={kinds} data={data} linkedKeys={linkedKeys} busy={busy}
                onLink={(k, x) => save(linkChange(kind, item, k, x), `Linked to ${nameOf(k, x)}.`)} />
        </>
    );
};

export default ConnectedMenu;

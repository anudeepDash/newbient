import React, { useEffect, useMemo, useState } from 'react';
import { collection, onSnapshot, query, where } from 'firebase/firestore';
import Ticket from 'lucide-react/dist/esm/icons/ticket';
import Mail from 'lucide-react/dist/esm/icons/mail';
import MessageCircle from 'lucide-react/dist/esm/icons/message-circle';
import Eye from 'lucide-react/dist/esm/icons/eye';
import RotateCw from 'lucide-react/dist/esm/icons/rotate-cw';
import Ban from 'lucide-react/dist/esm/icons/ban';
import Send from 'lucide-react/dist/esm/icons/send';
import QrCode from 'lucide-react/dist/esm/icons/qr-code';
import FileText from 'lucide-react/dist/esm/icons/file-text';
import Link2 from 'lucide-react/dist/esm/icons/link-2';
import CircleCheck from 'lucide-react/dist/esm/icons/circle-check';
import MoreHorizontal from 'lucide-react/dist/esm/icons/more-horizontal';
import ArrowUpCircle from 'lucide-react/dist/esm/icons/circle-arrow-up';
import ListChecks from 'lucide-react/dist/esm/icons/list-checks';
import Download from 'lucide-react/dist/esm/icons/download';
import Hand from 'lucide-react/dist/esm/icons/hand';
import { db } from '../../../lib/firebase';
import { cn } from '../../../lib/utils';
import TicketSaleLink from './TicketSaleLink';
import { useStore } from '../../../lib/store';
import { passesPost, pollPasses, staffPassList } from '../../../lib/passesApi';
import { downloadCsv, exportSubtitle, fileDate } from '../../../lib/xlsx';
import ExportMenu from '../ExportMenu';
import { Avatar, Badge, Button, Card, EmptyState, Menu, MenuItem } from '../ui';
import { ConfirmSheet } from './parts';
import { creatorHandle, creatorPhotoOf, formatDay } from './campaignModel';
import { channelState, hasFailure, passCategoryOptions, isInPersonOnly, remainingDue } from './ticketModel';
import Sheet from '../Sheet';
import ReentrySheet from '../ticketing/ReentrySheet';
import CalendarPlus from 'lucide-react/dist/esm/icons/calendar-plus';
import { Field, fieldCls } from '../uploads/UploadKit';
import { passCheckInDays, dayLabel } from '../ticketing/checkins';

/*
 * The campaign's Tickets tab: every ticket sent, who it went to, and how each
 * channel did (✓ sent, ✗ failed, – skipped), with Resend for one creator or
 * every failure, and Revoke. Past uploads are listed under it.
 */

const DOT = {
    ok: 'bg-emerald-500 text-white',
    failed: 'bg-rose-500 text-white',
    pending: 'bg-amber-400 text-gray-950',
    skipped: 'bg-black/[0.08] text-gray-500 dark:bg-white/[0.1] dark:text-zinc-400',
    none: 'bg-black/[0.05] text-gray-400 dark:bg-white/[0.06] dark:text-zinc-500',
};
const MARK = { ok: '✓', failed: '✗', pending: '…', skipped: '–', none: '–' };

/** ✓ / ✗ per channel: email, WhatsApp, and whether the creator has opened it in the app. */
export const DeliveryDots = ({ delivery, showSeen = false }) => {
    const items = [
        { key: 'email', icon: Mail, label: 'Email' },
        { key: 'whatsapp', icon: MessageCircle, label: 'WhatsApp' },
    ];
    return (
        <span className="flex shrink-0 items-center gap-1.5">
            {items.map(({ key, icon: Icon, label }) => {
                const st = channelState(delivery, key);
                const why = delivery?.[key]?.error || delivery?.[key]?.reason;
                return (
                    <span key={key} title={`${label}: ${delivery?.[key]?.status || 'not sent'}${why ? ` (${why})` : ''}`} className={cn('flex h-7 items-center gap-1 rounded-full px-2 text-[11px] font-bold', DOT[st])}>
                        <Icon size={11} /> {MARK[st]}
                    </span>
                );
            })}
            {showSeen && delivery?.inApp?.seenAt && (
                <span title={`Opened in the app ${formatDay(delivery.inApp.seenAt)}`} className={cn('flex h-7 items-center rounded-full px-2', DOT.ok)}><Eye size={11} /></span>
            )}
        </span>
    );
};

// The send log: from Firestore when the rules allow, otherwise with the passes through the API.
const useUploads = (campaignId) => {
    const [uploads, setUploads] = useState([]);
    useEffect(() => {
        if (!campaignId || !db) return undefined;
        let stopPoll = null;
        let alive = true;
        const unsub = onSnapshot(
            query(collection(db, 'ticket_uploads'), where('campaignId', '==', campaignId)),
            snap => setUploads(snap.docs.map(d => ({ ...d.data(), id: d.id })).sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')))),
            (error) => {
                if (error?.code !== 'permission-denied') { setUploads([]); return; }
                stopPoll = pollPasses(async () => {
                    const res = await staffPassList({ campaignId });
                    if (alive && res.ok) setUploads(res.data.uploads || []);
                });
            }
        );
        return () => { alive = false; unsub(); stopPoll?.(); };
    }, [campaignId]);
    return uploads;
};

const kindOf = (p) => (p.externalTicket?.kind === 'pdf' ? { icon: FileText, label: 'PDF' }
    : p.externalTicket?.kind === 'link' ? { icon: Link2, label: 'Link' }
    : p.qr === false && p.mode === 'guestlist' ? { icon: ListChecks, label: 'Guestlist' }
    : isInPersonOnly(p) ? { icon: Hand, label: 'Given in person' }
    : p.qr === false ? { icon: CircleCheck, label: 'Confirmation' }
    : { icon: QrCode, label: 'QR pass' });

const CampaignTickets = ({ campaign, applicants, passes, loaded, error, onSend }) => {
    const addToast = useStore(s => s.addToast);
    const uploads = useUploads(campaign.id);
    const [busy, setBusy] = useState('');
    const [revoke, setRevoke] = useState(null);
    const [retier, setRetier] = useState(null); // { pass, tier, qty } while changing a pass's category
    const [reentry, setReentry] = useState(false);
    const passTiers = useMemo(() => passCategoryOptions(campaign), [campaign]);

    const byKey = useMemo(() => {
        const m = new Map();
        applicants.forEach(a => { m.set(a.creator.id, a); if (a.creator.uid) m.set(a.creator.uid, a); });
        return m;
    }, [applicants]);
    const live = passes.filter(p => p.status !== 'revoked').sort((a, b) => String(b.issuedAt || '').localeCompare(String(a.issuedAt || '')));
    // Check-ins on every day, including those kept from before "Another day" let a pass in again.
    const inDays = new Map(live.map(p => [p.ref, passCheckInDays(p)]));
    const isIn = (p) => p.status === 'checked_in' || (inDays.get(p.ref) || []).length > 0;
    const inLabel = (p) => (isIn(p) ? ((inDays.get(p.ref) || []).map(dayLabel).join(', ') || 'Yes') : '');
    const people = (p) => Math.max(1, Number(p.qty) || 1);
    const checkIns = (() => {
        const perDay = {};
        let total = 0;
        live.forEach(p => {
            if (!isIn(p)) return;
            total += people(p);
            (inDays.get(p.ref) || []).forEach(d => { perDay[d] = (perDay[d] || 0) + people(p); });
        });
        return { total, perDay: Object.entries(perDay).sort(([a], [b]) => a.localeCompare(b)) };
    })();
    const failures = live.filter(hasFailure).length;
    const onList = live.filter(p => p.mode === 'guestlist' && p.qr === false && !p.externalTicket);
    const inHand = live.filter(isInPersonOnly);
    const owed = live.filter(p => remainingDue(p) > 0); // sent some of their passes, the rest still to go
    // Every pass handed over on ground, including to creators whose QR pass for the rest has gone out.
    const givenInPerson = live.reduce((n, p) => n + (Number(p.inPerson) > 0 ? Number(p.inPerson) : 0), 0);

    // The names for the venue's door list: "Riya Sharma + 1", with their handle and category.
    const exportGuestlist = () => downloadCsv({
        filename: `guestlist_${(campaign.title || 'campaign').replace(/[^\w]+/g, '-').toLowerCase()}_${fileDate()}`,
        columns: [
            { header: 'Name on the list', key: 'listName' }, { header: 'People', key: 'qty' }, { header: 'Category', key: 'tier' },
            { header: 'Instagram', key: 'instagram' }, { header: 'Reference', key: 'ref' }, { header: 'Checked in', key: 'checkedIn' },
        ],
        rows: [...onList].sort((a, b) => String(a.holderName || '').localeCompare(String(b.holderName || ''))).map(p => {
            const qty = Math.max(1, Number(p.qty) || 1);
            const entry = byKey.get(p.creatorId) || byKey.get(p.holderUid);
            const handle = entry ? creatorHandle(entry.creator) : '';
            return {
                listName: `${p.holderName || entry?.creator?.name || 'Creator'}${qty > 1 ? ` + ${qty - 1}` : ''}`,
                qty,
                tier: p.tier || '',
                instagram: handle ? `@${handle}` : '',
                ref: p.qrCode || p.ref,
                checkedIn: inLabel(p),
            };
        }),
    });

    // Every ticket still valid: who has it, what it is, how many, how it was delivered.
    // Excel and Google Sheets get a tab per kind of ticket and per category as well.
    const issuedSpec = () => {
        const deliveryOf = (d, key) => d?.[key]?.status || '';
        const spec = {
            sheetName: 'All tickets',
            title: `${campaign.title || 'Campaign'}: tickets`,
            subtitle: exportSubtitle(live.length, 'ticket'),
            totals: { qty: true, inPerson: true },
            filename: `tickets_${(campaign.title || 'campaign').replace(/[^\w]+/g, '-').toLowerCase()}_${fileDate()}`,
            columns: [
                { header: 'Name', key: 'name' }, { header: 'Instagram', key: 'instagram' }, { header: 'Phone', key: 'phone' },
                { header: 'Email', key: 'email' }, { header: 'Type', key: 'type' }, { header: 'Category', key: 'tier' },
                { header: 'Tickets', key: 'qty', type: 'number' }, { header: 'Tickets due', key: 'qtyDue', type: 'number' }, { header: 'Given in person', key: 'inPerson', type: 'number' },
                { header: 'Reference', key: 'ref' }, { header: 'Issued', key: 'issued' }, { header: 'Email delivery', key: 'emailStatus' },
                { header: 'WhatsApp delivery', key: 'waStatus' }, { header: 'Opened in app', key: 'seen' }, { header: 'Checked in', key: 'checkedIn' },
            ],
            rows: live.map(p => {
                const entry = byKey.get(p.creatorId) || byKey.get(p.holderUid);
                const handle = entry ? creatorHandle(entry.creator) : '';
                return {
                    name: p.holderName || entry?.creator?.name || '',
                    instagram: handle ? `@${handle}` : '',
                    phone: p.holderPhone || entry?.creator?.phone || '',
                    email: p.holderEmail || entry?.creator?.email || '',
                    type: kindOf(p).label,
                    tier: p.tier || '',
                    qty: isInPersonOnly(p) ? 0 : Math.max(1, Number(p.qty) || 1),
                    qtyDue: remainingDue(p) > 0 ? p.qtyDue : '',
                    inPerson: Number(p.inPerson) > 0 ? Number(p.inPerson) : '',
                    ref: p.ref,
                    issued: p.issuedAt ? formatDay(p.issuedAt) : '',
                    emailStatus: deliveryOf(p.delivery, 'email'),
                    waStatus: deliveryOf(p.delivery, 'whatsapp'),
                    seen: p.delivery?.inApp?.seenAt ? 'Yes' : '',
                    checkedIn: inLabel(p),
                };
            }),
        };
        const tabsBy = (keyOf, label) => {
            const groups = new Map();
            spec.rows.forEach(r => { const k = keyOf(r); if (k) { if (!groups.has(k)) groups.set(k, []); groups.get(k).push(r); } });
            return groups.size < 2 ? [] : [...groups.entries()].map(([k, rows]) => ({
                sheetName: label(k), title: label(k), subtitle: exportSubtitle(rows.length, 'ticket'), rows,
            }));
        };
        spec.sheets = [...tabsBy(r => r.type, k => k), ...tabsBy(r => r.tier, k => `Category - ${k}`)];
        return spec;
    };

    const resend = async (body, key) => {
        setBusy(key);
        const res = await passesPost('resend', { campaignId: campaign.id, ...body }, { timeoutMs: 60000 });
        setBusy('');
        if (!res.ok) {
            addToast(res.error || 'Please try again.', 'error', {
                title: "Couldn't resend",
                action: { label: 'Try again', onClick: () => resend(body, key) },
            });
            return;
        }
        const failed = res.data.results.filter(r => r.outcome === 'failed').length;
        const total = res.data.results.length;
        if (!total) addToast('Nothing to resend.', 'info');
        else if (failed) addToast(`${failed} still didn't go through. Try those again in a bit.`, 'warning', { title: `Resent ${total - failed} of ${total}` });
        else addToast('Resent.', 'success');
    };

    // Upgrade (or move) a pass to another category; same code, the creator is told on every channel.
    const doRetier = async (allowOver = false) => {
        if (!retier?.tier.trim() && !retier?.qty) return;
        setBusy(`retier:${retier.pass.ref}`);
        const res = await passesPost('retier', { ref: retier.pass.ref, tier: retier.tier.trim() || undefined, qty: retier.qty || undefined, allowOver });
        setBusy('');
        if (!res.ok) {
            addToast(res.error || 'Please try again.', 'error', {
                title: 'Ticket not moved',
                action: res.code === 'SOLD_OUT' ? { label: 'Send anyway', onClick: () => doRetier(true) } : { label: 'Try again', onClick: () => doRetier() },
            });
            return;
        }
        if (res.data.outcome === 'unchanged') addToast('Nothing changed.', 'info');
        else if (res.data.moved === false) addToast(res.data.silent ? 'Saved.' : 'Their ticket went out again with the new count.', 'success', { title: `Now ${retier.qty} ${Number(retier.qty) === 1 ? 'ticket' : 'tickets'}` });
        else if (res.data.silent) addToast('Their QR pass will come in this category.', 'success', { title: `Moved to ${retier.tier.trim()}` });
        else addToast("They've been told about the change.", 'success', { title: `Moved to ${retier.tier.trim()}` });
        setRetier(null);
    };

    // A first send was for fewer than they're due: send the remaining, on the same pass.
    const sendRemaining = async (list, allowOver = false) => {
        setBusy('remaining');
        let ok = 0;
        let failed = null;
        const full = [];
        for (const p of list) {
            const res = await passesPost('retier', { ref: p.ref, qty: p.qtyDue, allowOver }, { timeoutMs: 60000 });
            if (res.ok) ok += 1; else { failed = res; if (res.code === 'SOLD_OUT') full.push(p); }
        }
        setBusy('');
        if (failed) addToast(failed.error || 'Please try again.', ok ? 'warning' : 'error', { title: ok ? `Sent to ${ok}, ${list.length - ok} didn’t go through` : 'Remaining tickets not sent', ...(full.length ? { action: { label: 'Send anyway', onClick: () => sendRemaining(full, true) } } : {}) });
        else addToast(list.length === 1 ? `Their ticket went out again, now for ${list[0].qtyDue}.` : `${ok} creators got their ticket again with the full count.`, 'success', { title: 'Remaining tickets sent' });
    };

    const doRevoke = async () => {
        const res = await passesPost('revoke', { ref: revoke.ref });
        if (!res.ok) {
            addToast(res.error || 'Please try again.', 'error', {
                title: 'Ticket not revoked',
                action: { label: 'Try again', onClick: () => doRevoke() },
            });
            return;
        }
        addToast('You can send them a new one now.', 'success', { title: 'Ticket revoked' });
        setRevoke(null);
    };

    return (
        <div className="space-y-4">
            <Card className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
                <div className="min-w-0 flex-1">
                    <p className="text-[15px] font-bold">Event passes</p>
                    <p className="text-[13px] text-gray-500">
                        {[
                            campaign.passKind === 'confirmation' ? 'Confirmation, no QR' : campaign.passKind === 'guestlist' ? 'Guestlist, no QR' : 'QR pass',
                            `${campaign.ticketsPerCreator || 1} per creator`,
                            onList.length > 0 && `${onList.length} on the guestlist`,
                            givenInPerson > 0 && `${givenInPerson} given in person${inHand.length > 0 ? ` (${inHand.length} still to get a QR pass for the rest)` : ''}`,
                        ].filter(Boolean).join(' · ')}.
                    </p>
                    {checkIns.total > 0 && (
                        <p className="mt-1 text-[13px] font-semibold text-emerald-700 dark:text-emerald-300">
                            {checkIns.total} {checkIns.total === 1 ? 'person' : 'people'} checked in
                            {checkIns.perDay.length > 1 || (checkIns.perDay.length === 1 && checkIns.perDay[0][1] !== checkIns.total) ? `: ${checkIns.perDay.map(([d, n]) => `${dayLabel(d)} ${n}`).join(' · ')}` : checkIns.perDay.length === 1 ? ` on ${dayLabel(checkIns.perDay[0][0])}` : ''}
                        </p>
                    )}
                </div>
                <div className="flex flex-wrap gap-2">
                    {live.length > 0 && <ExportMenu label="Tickets" getSpec={issuedSpec} hint="Every ticket, with a tab for each kind and category" />}
                    {onList.length > 0 && <Button onClick={exportGuestlist} className="h-11"><Download size={14} /> Guestlist</Button>}
                    {owed.length > 0 && <Button onClick={() => sendRemaining(owed)} disabled={Boolean(busy)} className="h-11"><Send size={14} /> {busy === 'remaining' ? 'Sending…' : `Send the remaining to ${owed.length}`}</Button>}
                    {failures > 0 && <Button onClick={() => resend({ failedOnly: true }, 'failed')} disabled={Boolean(busy)} className="h-11"><RotateCw size={14} /> Resend {failures} failed</Button>}
                    {/* A show over more than one day: the QR passes sent get in again (same QR, or new codes). */}
                    {live.some(p => p.qr !== false && !p.externalTicket) && <Button onClick={() => setReentry(true)} className="h-11"><CalendarPlus size={14} /> Another day</Button>}
                    <Button variant="accent" onClick={() => onSend()} className="h-11 flex-1 sm:flex-none"><Send size={14} /> Send tickets or guestlist</Button>
                </div>
            </Card>

            <TicketSaleLink campaign={campaign} />

            {error && (
                <p className="rounded-xl bg-amber-500/10 px-3.5 py-3 text-[13px] text-amber-800 dark:text-amber-300">Tickets couldn’t be loaded just now. They refresh on their own; check your connection if this stays.</p>
            )}

            {!loaded ? (
                <Card className="h-32 animate-pulse" />
            ) : live.length === 0 ? (error ? null : (
                <EmptyState icon={Ticket} title="No tickets sent yet" description="Tickets you send show up here with how each one was delivered." />
            )) : (
                <Card className="divide-y divide-black/[0.05] p-0 dark:divide-white/[0.06]">
                    {live.map(p => {
                        const entry = byKey.get(p.creatorId) || byKey.get(p.holderUid);
                        const kind = kindOf(p);
                        return (
                            <div key={p.ref} className="flex flex-wrap items-center gap-3 px-4 py-3 sm:flex-nowrap">
                                <Avatar src={entry ? creatorPhotoOf(entry.creator) : ''} name={p.holderName} size={36} />
                                <div className="min-w-0 flex-1">
                                    <p className="truncate text-[14px] font-semibold">{p.holderName || entry?.creator?.name || 'Creator'}</p>
                                    <p className="flex items-center gap-1.5 truncate text-[12px] text-gray-500">
                                        <kind.icon size={12} /> {kind.label}
                                        {p.externalTicket && p.qr !== false && <> + <QrCode size={12} /> QR pass</>}
                                        {isInPersonOnly(p) ? <> · {Number(p.inPerson) || 1}</> : Number(p.qty) > 1 && <> · {p.qty}</>}
                                        {Number(p.inPerson) > 0 && !isInPersonOnly(p) && <> · + {p.inPerson} in person</>}
                                        {p.tier && <> · {p.tier}</>}
                                        {remainingDue(p) > 0 && <Badge tone="amber" className="ml-1">{p.qty || 1} of {p.qtyDue} sent</Badge>}
                                        {isIn(p) && <Badge tone="green" className="ml-1">{(inDays.get(p.ref) || []).length ? `In · ${(inDays.get(p.ref) || []).map(dayLabel).join(', ')}` : 'Checked in'}</Badge>}
                                    </p>
                                </div>
                                <DeliveryDots delivery={p.delivery} showSeen />
                                <Menu trigger={({ toggle }) => <Button size="sm" variant="ghost" onClick={toggle} aria-label="Ticket actions" className="h-10 w-10 px-0"><MoreHorizontal size={16} /></Button>}>
                                    {!isInPersonOnly(p) && <MenuItem icon={RotateCw} onClick={() => resend({ ref: p.ref }, p.ref)}>{busy === p.ref ? 'Resending…' : 'Resend'}</MenuItem>}
                                    {remainingDue(p) > 0 && <MenuItem icon={Send} onClick={() => sendRemaining([p])}>Send the remaining {remainingDue(p)}</MenuItem>}
                                    {!p.externalTicket && <MenuItem icon={ArrowUpCircle} onClick={() => setRetier({ pass: p, tier: p.tier || '', qty: String(p.qty || '') })}>Change category or count</MenuItem>}
                                    <MenuItem icon={Ban} danger onClick={() => setRevoke(p)}>Revoke</MenuItem>
                                </Menu>
                            </div>
                        );
                    })}
                </Card>
            )}

            {uploads.length > 0 && (
                <div className="space-y-2">
                    <p className="px-1 text-[13px] font-bold text-gray-500">Sends</p>
                    <Card className="divide-y divide-black/[0.05] p-0 text-[13px] dark:divide-white/[0.06]">
                        {uploads.slice(0, 10).map(u => {
                            const sent = (u.counts?.issued || 0) + (u.counts?.updated || 0);
                            return (
                                <div key={u.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2.5">
                                    <span className="font-semibold">{u.mode === 'qr' ? 'Newbi passes' : u.fileName || 'CSV'}</span>
                                    <span className="text-gray-500">{formatDay(u.createdAt)}{u.by ? ` · ${u.by}` : ''}</span>
                                    <span className="ml-auto flex flex-wrap gap-1.5">
                                        <Badge tone="green">{sent} sent</Badge>
                                        {u.counts?.unchanged > 0 && <Badge tone="gray">{u.counts.unchanged} unchanged</Badge>}
                                        {u.counts?.failed > 0 && <Badge tone="rose">{u.counts.failed} failed</Badge>}
                                        {u.channels?.email?.failed > 0 && <Badge tone="rose">{u.channels.email.failed} email ✗</Badge>}
                                        {u.channels?.whatsapp?.failed > 0 && <Badge tone="rose">{u.channels.whatsapp.failed} WhatsApp ✗</Badge>}
                                    </span>
                                </div>
                            );
                        })}
                    </Card>
                </div>
            )}

            <Sheet
                open={Boolean(retier)}
                onClose={() => setRetier(null)}
                title="Change category or count"
                subtitle={retier ? `${retier.pass.holderName || 'Creator'} · now ${retier.pass.tier || 'no category'}` : ''}
                footer={(
                    <Button variant="accent" className="h-11 w-full" onClick={() => doRetier()} disabled={(!retier?.tier.trim() && !retier?.qty) || busy.startsWith('retier:')}>
                        <ArrowUpCircle size={15} /> {busy.startsWith('retier:') ? 'Saving…' : isInPersonOnly(retier?.pass) ? 'Save' : 'Update and tell them'}
                    </Button>
                )}
            >
                {retier && (
                    <div className="space-y-4">
                        {passTiers.length > 0 && (
                            <div className="flex flex-wrap gap-2">
                                {passTiers.map(t => (
                                    <button
                                        key={t.name}
                                        type="button"
                                        onClick={() => setRetier(r => ({ ...r, tier: t.name, qty: t.qty ? String(t.qty) : r.qty }))}
                                        aria-pressed={retier.tier === t.name}
                                        className={cn('h-10 rounded-full px-4 text-[13px] font-bold', retier.tier === t.name ? 'bg-gray-900 text-white dark:bg-white dark:text-black' : 'bg-black/[0.05] text-gray-700 dark:bg-white/[0.06] dark:text-zinc-300')}
                                    >
                                        {t.name}{t.minFollowers ? ` · ${t.minFollowers.toLocaleString('en-IN')}+` : ''}
                                    </button>
                                ))}
                            </div>
                        )}
                        <div className="grid gap-3 sm:grid-cols-2">
                            <Field label="Category" optional><input className={fieldCls} value={retier.tier} onChange={e => setRetier(r => ({ ...r, tier: e.target.value }))} placeholder="e.g. VIP" maxLength={80} /></Field>
                            <Field label={isInPersonOnly(retier.pass) ? 'Given in person' : 'Tickets'} optional><input className={fieldCls} type="number" min="1" max="20" inputMode="numeric" value={retier.qty} onChange={e => setRetier(r => ({ ...r, qty: e.target.value }))} /></Field>
                        </div>
                        <p className="text-[13px] text-gray-500">{isInPersonOnly(retier.pass) ? 'Nothing is sent now. Their QR pass, when you send everyone’s, comes in this category.' : 'Same pass and code. They get the update in the app, by email and on WhatsApp.'}</p>
                    </div>
                )}
            </Sheet>

            <ConfirmSheet
                open={Boolean(revoke)}
                onClose={() => setRevoke(null)}
                title="Revoke this ticket?"
                message={`${revoke?.holderName || 'The creator'}'s ticket stops working at the gate and disappears from their campaign. You can send a new one afterwards.`}
                confirmLabel="Revoke"
                tone="danger"
                onConfirm={doRevoke}
            />
            <ReentrySheet open={reentry} onClose={() => setReentry(false)} campaignId={campaign.id} title={campaign.title} />
        </div>
    );
};

export default CampaignTickets;

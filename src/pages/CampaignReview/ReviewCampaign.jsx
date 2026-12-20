import React, { useMemo, useState } from 'react';
import Users from 'lucide-react/dist/esm/icons/users';
import UserCheck from 'lucide-react/dist/esm/icons/user-check';
import UserX from 'lucide-react/dist/esm/icons/user-x';
import Inbox from 'lucide-react/dist/esm/icons/inbox';
import CheckCheck from 'lucide-react/dist/esm/icons/check-check';
import Check from 'lucide-react/dist/esm/icons/check';
import MessageSquare from 'lucide-react/dist/esm/icons/message-square';
import ExternalLink from 'lucide-react/dist/esm/icons/external-link';
import ImageIcon from 'lucide-react/dist/esm/icons/image';
import MapPin from 'lucide-react/dist/esm/icons/map-pin';
import Layers from 'lucide-react/dist/esm/icons/layers';
import { useStore } from '../../lib/store';
import { callPoc } from '../../lib/pocApi';
import { cn } from '../../lib/utils';
import { Avatar, Badge, Button, Card, EmptyState, SearchInput, SegmentedTabs, StatTile } from '../../components/admin/ui';
import { CampaignThumb, CheckBox, ConfirmSheet, Spinner } from '../../components/admin/campaigns/parts';
import { ChangesSheet } from '../../components/admin/campaigns/ActionSheets';
import { formatCount, formatDay, taskTypeOf } from '../../components/admin/campaigns/campaignModel';

/*
 * One campaign, as its POC sees it (data from api/_lib/campaignPocs.js
 * poc-campaign): applicants to shortlist, and deliverables to approve or send
 * back with a note. No contact details, payments, tickets or edits.
 */
const STATUS = { open: ['Open', 'green'], draft: ['Draft', 'gray'], live: ['Live', 'amber'], closed: ['Closed', 'rose'] };
const WORK = {
    submitted: { label: 'To review', tone: 'amber' },
    approved: { label: 'Approved', tone: 'green' },
    rejected: { label: 'Changes asked', tone: 'rose' },
};
const WORK_FILTERS = {
    review: { label: 'To review', test: s => s === 'submitted' },
    approved: { label: 'Approved', test: s => s === 'approved' },
    rejected: { label: 'Changes asked', test: s => s === 'rejected' },
    all: { label: 'All', test: () => true },
};
const PEOPLE_FILTERS = {
    all: { label: 'Everyone', test: () => true },
    shortlisted: { label: 'Shortlisted', test: e => e.shortlisted },
    open: { label: 'Not shortlisted', test: e => !e.shortlisted },
};
// Tabs that scroll sideways on a phone instead of widening the page.
const SCROLL_ROW = '-mx-4 max-w-[100vw] overflow-x-auto px-4 [scrollbar-width:none] sm:mx-0 sm:px-0 [&::-webkit-scrollbar]:hidden';
const igUrl = (handle) => (handle ? `https://instagram.com/${handle}` : '');

const ReviewCampaign = ({ data, reload }) => {
    const addToast = useStore(s => s.addToast);
    const { campaign } = data;
    const [entries, setEntries] = useState(data.entries || []);
    const [tab, setTab] = useState(() => ((data.entries || []).some(e => Object.values(e.work || {}).some(w => w.status === 'submitted')) ? 'deliverables' : 'applicants'));
    const [people, setPeople] = useState('all');
    const [workFilter, setWorkFilter] = useState('review');
    const [query, setQuery] = useState('');
    const [checked, setChecked] = useState(() => new Set());
    const [confirm, setConfirm] = useState(null);
    const [changes, setChanges] = useState(null); // { entry, task }
    const [saving, setSaving] = useState({}); // `${key}|${taskId}` or key → true while it saves

    // A fresh load from the server replaces what's shown.
    const [shownData, setShownData] = useState(data);
    if (shownData !== data) {
        setShownData(data);
        setEntries(data.entries || []);
    }

    const applicants = useMemo(() => entries.filter(e => !e.orphan), [entries]);
    const shortlisted = applicants.filter(e => e.shortlisted).length;
    const rows = useMemo(() => campaign.tasks.map(task => ({
        task,
        items: entries
            .filter(e => e.work?.[task.id])
            .map(e => ({ entry: e, work: e.work[task.id] }))
            .sort((a, b) => (a.work.status === 'submitted' ? 0 : 1) - (b.work.status === 'submitted' ? 0 : 1)),
    })), [campaign.tasks, entries]);
    const allWork = rows.flatMap(r => r.items);
    const toReview = allWork.filter(i => i.work.status === 'submitted').length;
    const approvedCount = allWork.filter(i => i.work.status === 'approved').length;

    const term = query.trim().toLowerCase();
    const matches = (e) => !term || [e.name, e.instagram, e.city, e.newbiId].some(v => String(v || '').toLowerCase().includes(term));
    const visiblePeople = applicants
        .filter(PEOPLE_FILTERS[people].test)
        .filter(matches)
        .sort((x, y) => (Number(y.shortlisted) - Number(x.shortlisted)) || (Number(y.meetsCriteria) - Number(x.meetsCriteria)) || (y.followers - x.followers));
    const checkedEntries = visiblePeople.filter(e => checked.has(e.key));

    const failed = (res, title) => {
        addToast(res.error, 'error', { title });
        // Access ended (campaign closed, or taken off the list): reload shows why.
        if (res.status === 401 || res.status === 403) reload(true);
    };

    /* ---------- shortlist ---------- */

    const shortlist = async (list, add) => {
        const keys = list.map(e => e.key);
        setSaving(s => ({ ...s, ...Object.fromEntries(keys.map(k => [k, true])) }));
        const res = await callPoc('poc-shortlist', { campaignId: campaign.id, keys, shortlist: add });
        setSaving(s => { const next = { ...s }; keys.forEach(k => { delete next[k]; }); return next; });
        if (!res.ok) { failed(res, add ? 'Not shortlisted' : 'Not removed'); return; }
        const done = new Set(res.data.done || []);
        setEntries(cur => cur.map(e => (done.has(e.key) ? { ...e, shortlisted: add } : e)));
        setChecked(new Set());
        const n = done.size;
        const skipped = res.data.skipped || [];
        if (n) addToast(add ? 'They’re told by email, WhatsApp and the app, with the campaign group link.' : 'They can no longer send work for this campaign.', 'success', {
            title: add ? `${n} creator${n === 1 ? '' : 's'} shortlisted` : `${n} removed from the shortlist`,
        });
        if (skipped.length) addToast(skipped.map(s => s.reason).filter(Boolean)[0] || 'Some couldn’t be changed.', 'warning', { title: `${skipped.length} not changed` });
        reload(true);
    };

    const askShortlist = (list) => setConfirm({
        title: list.length === 1 ? `Shortlist ${list[0].name || 'this creator'}?` : `Shortlist ${list.length} creators?`,
        message: 'They’re told straight away (email, WhatsApp and the app) and can start on the deliverables.',
        confirmLabel: 'Shortlist',
        tone: 'accent',
        run: () => shortlist(list, true),
    });
    const askRemove = (entry) => setConfirm({
        title: `Remove ${entry.name || 'this creator'} from the shortlist?`,
        message: 'They won’t be able to send work for this campaign. Someone who has already sent work can only be removed by the Newbi team.',
        confirmLabel: 'Remove',
        tone: 'danger',
        run: () => shortlist([entry], false),
    });

    /* ---------- review ---------- */

    const review = async (items, status, reason = '') => {
        const ids = items.map(i => `${i.entry.key}|${i.task.id}`);
        setSaving(s => ({ ...s, ...Object.fromEntries(ids.map(k => [k, true])) }));
        const res = await callPoc('poc-review', {
            campaignId: campaign.id,
            reviews: items.map(i => ({ key: i.entry.key, taskId: i.task.id, status, reason })),
        });
        setSaving(s => { const next = { ...s }; ids.forEach(k => { delete next[k]; }); return next; });
        if (!res.ok) { failed(res, 'Review not saved'); throw new Error(res.error); }
        const at = res.data.reviewedAt || new Date().toISOString();
        const done = new Set(items.map(i => `${i.entry.key}|${i.task.id}`));
        (res.data.missing || []).forEach(m => done.delete(`${m.key}|${m.taskId}`));
        setEntries(cur => cur.map(e => {
            const mine = campaign.tasks.filter(t => done.has(`${e.key}|${t.id}`));
            if (!mine.length) return e;
            const work = { ...e.work };
            mine.forEach(t => { work[t.id] = { ...work[t.id], status, rejectionReason: status === 'rejected' ? reason : '', reviewedAt: at }; });
            return { ...e, work };
        }));
        const n = res.data.reviewed || 0;
        addToast(status === 'approved' ? (n === 1 ? 'Approved. The creator is told.' : `${n} approved. Each creator is told.`) : 'Feedback sent to the creator.', 'success');
        reload(true);
    };
    const approve = (entry, task) => review([{ entry, task }], 'approved').catch(() => {});
    const askApproveAll = (task, items) => setConfirm({
        title: `Approve ${items.length} post${items.length === 1 ? '' : 's'}?`,
        message: `Everything waiting on “${task.title}” is approved and each creator is told.`,
        confirmLabel: 'Approve all',
        tone: 'success',
        run: () => review(items.map(i => ({ entry: i.entry, task })), 'approved').catch(() => {}),
    });

    const [statusLabel, statusTone] = STATUS[campaign.status] || STATUS.open;

    /* ---------- pieces ---------- */

    const who = (e, size = 40) => (
        <div className="flex min-w-0 items-center gap-3">
            <Avatar src={e.photo} name={e.name || e.instagram || '?'} size={size} />
            <div className="min-w-0">
                <p className="truncate text-[14px] font-bold">{e.name || (e.instagram ? `@${e.instagram}` : 'Creator')}</p>
                <div className="flex flex-wrap items-center gap-x-2 text-[12px] text-gray-500 dark:text-zinc-400">
                    {e.instagram && <a href={igUrl(e.instagram)} target="_blank" rel="noopener noreferrer" className="font-semibold text-pink-600 hover:underline dark:text-neon-pink">@{e.instagram}</a>}
                    {e.followers > 0 && <span>{formatCount(e.followers)} followers</span>}
                    {e.newbiId && <span className="tabular-nums">{e.newbiId}</span>}
                </div>
            </div>
        </div>
    );

    const applicantsTab = (
        <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2">
                <div className={SCROLL_ROW}>
                    <SegmentedTabs value={people} onChange={(v) => { setPeople(v); setChecked(new Set()); }} items={Object.entries(PEOPLE_FILTERS).map(([value, f]) => ({
                        value, label: f.label, count: applicants.filter(f.test).length,
                    }))} />
                </div>
                <SearchInput value={query} onChange={setQuery} placeholder="Search name, @handle, city" className="min-w-[200px] flex-1" />
            </div>
            {checkedEntries.length > 0 && (
                <div className="sticky top-16 z-20 flex items-center gap-2 rounded-2xl border border-pink-500/30 bg-white p-2 pl-4 shadow-sm dark:bg-[#0d0f15]">
                    <span className="text-[13px] font-semibold">{checkedEntries.length} selected</span>
                    <Button variant="ghost" size="sm" onClick={() => setChecked(new Set())} className="ml-auto h-10">Clear</Button>
                    {checkedEntries.some(e => !e.shortlisted) && (
                        <Button variant="accent" onClick={() => askShortlist(checkedEntries.filter(e => !e.shortlisted))} className="h-10"><UserCheck size={14} /> Shortlist {checkedEntries.filter(e => !e.shortlisted).length}</Button>
                    )}
                </div>
            )}
            {visiblePeople.length === 0 ? (
                <Card className="rounded-2xl">
                    <EmptyState icon={Users} title={applicants.length ? 'Nobody here' : 'No applicants yet'} description={applicants.length ? 'Try another filter or search.' : 'Creators who apply show up here.'} />
                </Card>
            ) : (
                <Card className="divide-y divide-black/[0.05] overflow-hidden rounded-2xl dark:divide-white/[0.06]">
                    {visiblePeople.map(e => (
                        <div key={e.key} className="flex flex-col gap-3 p-3 sm:flex-row sm:items-center sm:p-4">
                            <div className="flex min-w-0 flex-1 items-center gap-1">
                                {!e.shortlisted ? (
                                    <CheckBox checked={checked.has(e.key)} label={`Select ${e.name || e.instagram}`} onChange={(v) => setChecked(cur => { const next = new Set(cur); if (v) next.add(e.key); else next.delete(e.key); return next; })} className="-ml-2" />
                                ) : <span className="-ml-2 w-10 shrink-0" />}
                                <div className="min-w-0 flex-1">
                                    {who(e)}
                                    <div className="mt-2 flex flex-wrap gap-1.5 pl-[52px]">
                                        {e.shortlisted && <Badge tone="pink"><UserCheck size={11} /> Shortlisted</Badge>}
                                        {e.meetsCriteria ? <Badge tone="green">Meets the criteria</Badge> : <Badge tone="gray">Below the criteria</Badge>}
                                        {e.city && <Badge tone="gray"><MapPin size={10} /> {e.city}</Badge>}
                                        {e.niches.map(n => <Badge key={n} tone="violet">{n}</Badge>)}
                                        {e.college && <Badge tone="blue">{e.college}</Badge>}
                                    </div>
                                </div>
                            </div>
                            <div className="flex shrink-0 gap-2 pl-[52px] sm:pl-0">
                                {e.shortlisted ? (
                                    <Button variant="ghost" onClick={() => askRemove(e)} disabled={saving[e.key]} className="h-11 text-gray-500 hover:text-rose-600">
                                        {saving[e.key] ? <Spinner /> : <UserX size={14} />} Remove
                                    </Button>
                                ) : (
                                    <Button variant="accent" onClick={() => askShortlist([e])} disabled={saving[e.key]} className="h-11">
                                        {saving[e.key] ? <Spinner /> : <UserCheck size={14} />} Shortlist
                                    </Button>
                                )}
                            </div>
                        </div>
                    ))}
                </Card>
            )}
        </div>
    );

    const deliverablesTab = (
        <div className="space-y-4">
            <div className={SCROLL_ROW}>
                <SegmentedTabs value={workFilter} onChange={setWorkFilter} items={Object.entries(WORK_FILTERS).map(([value, f]) => ({
                    value, label: f.label, count: allWork.filter(i => f.test(i.work.status)).length, highlight: value === 'review' && toReview > 0,
                }))} />
            </div>
            {campaign.tasks.length === 0 ? (
                <Card className="rounded-2xl"><EmptyState icon={Layers} title="No deliverables yet" description="The Newbi team hasn’t added the posts for this campaign yet." /></Card>
            ) : rows.map(({ task, items }) => {
                const shown = items.filter(i => WORK_FILTERS[workFilter].test(i.work.status)).filter(i => matches(i.entry));
                const waiting = items.filter(i => i.work.status === 'submitted');
                const Type = taskTypeOf(task.taskType).icon;
                return (
                    <Card key={task.id} className="overflow-hidden rounded-2xl">
                        <div className="flex flex-wrap items-center gap-3 border-b border-black/[0.05] p-3 dark:border-white/[0.06] sm:p-4">
                            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-pink-500/10 text-pink-600 dark:text-neon-pink"><Type size={17} /></span>
                            <div className="min-w-0 flex-1">
                                <p className="truncate text-[15px] font-bold">{task.title}</p>
                                <p className="text-[12px] text-gray-500 dark:text-zinc-400">
                                    {taskTypeOf(task.taskType).label}{task.required ? '' : ' · optional'}{task.deadline ? ` · due ${formatDay(task.deadline)}` : ''} · {items.length} sent
                                </p>
                            </div>
                            {waiting.length > 1 && (
                                <Button variant="success" onClick={() => askApproveAll(task, waiting)} className="h-10"><CheckCheck size={14} /> Approve all {waiting.length}</Button>
                            )}
                        </div>
                        {shown.length === 0 ? (
                            <p className="p-4 text-center text-[13px] text-gray-500 dark:text-zinc-400">
                                {items.length === 0 ? 'Nothing sent yet.' : workFilter === 'review' ? 'All caught up here.' : 'Nothing here.'}
                            </p>
                        ) : (
                            <div className="divide-y divide-black/[0.05] dark:divide-white/[0.06]">
                                {shown.map(({ entry, work }) => {
                                    const id = `${entry.key}|${task.id}`;
                                    const meta = WORK[work.status] || WORK.submitted;
                                    return (
                                        <div key={id} className="flex flex-col gap-3 p-3 sm:flex-row sm:items-start sm:p-4">
                                            <div className="min-w-0 flex-1 space-y-2">
                                                {who(entry, 36)}
                                                <div className="flex flex-wrap items-center gap-2">
                                                    <Badge tone={meta.tone}>{meta.label}</Badge>
                                                    {work.test && <Badge tone="gray">Test</Badge>}
                                                    {work.submittedAt && <span className="text-[12px] text-gray-500 dark:text-zinc-400">Sent {formatDay(work.submittedAt)}</span>}
                                                </div>
                                                <div className="flex flex-wrap gap-2">
                                                    {work.contentLink && (
                                                        <Button as="a" href={work.contentLink} target="_blank" rel="noopener noreferrer" size="sm" variant="secondary" className="h-10"><ExternalLink size={13} /> Open the post</Button>
                                                    )}
                                                    {work.proofUrl && (
                                                        <Button as="a" href={work.proofUrl} target="_blank" rel="noopener noreferrer" size="sm" variant="secondary" className="h-10"><ImageIcon size={13} /> Screenshot</Button>
                                                    )}
                                                    {!work.contentLink && !work.proofUrl && <span className="text-[12px] text-gray-500 dark:text-zinc-400">No link was sent with this one.</span>}
                                                </div>
                                                {work.note && <p className="rounded-xl bg-black/[0.03] p-2.5 text-[13px] text-gray-600 dark:bg-white/[0.04] dark:text-zinc-300">“{work.note}”</p>}
                                                {work.status === 'rejected' && work.rejectionReason && (
                                                    <p className="text-[13px] text-rose-700 dark:text-rose-300"><span className="font-semibold">Changes asked:</span> {work.rejectionReason}</p>
                                                )}
                                            </div>
                                            <div className="flex shrink-0 gap-2">
                                                {work.status !== 'approved' && (
                                                    <Button variant="success" onClick={() => approve(entry, task)} disabled={saving[id]} className="h-11">
                                                        {saving[id] ? <Spinner /> : <Check size={14} />} Approve
                                                    </Button>
                                                )}
                                                {work.status !== 'rejected' && (
                                                    <Button variant="secondary" onClick={() => setChanges({ entry, task })} disabled={saving[id]} className="h-11">
                                                        <MessageSquare size={14} /> {work.status === 'approved' ? 'Ask for changes' : 'Changes'}
                                                    </Button>
                                                )}
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        )}
                    </Card>
                );
            })}
        </div>
    );

    return (
        <div className="space-y-5">
            <Card className="flex flex-col gap-4 rounded-2xl p-4 sm:flex-row sm:items-center sm:p-5">
                <CampaignThumb campaign={campaign} className="aspect-video w-full shrink-0 rounded-xl sm:w-44" />
                <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                        <Badge tone={statusTone}>{statusLabel}</Badge>
                        {campaign.brand && <span className="text-[12px] font-semibold text-gray-500 dark:text-zinc-400">{campaign.brand}</span>}
                    </div>
                    <h1 className="mt-1.5 text-xl font-extrabold leading-tight tracking-tight sm:text-2xl">{campaign.title}</h1>
                    <p className="mt-1 text-[13px] text-gray-500 dark:text-zinc-400">
                        Shortlist creators and review their posts. Your access ends when the campaign is closed.
                    </p>
                </div>
            </Card>

            <div className="grid grid-cols-3 gap-3">
                <StatTile icon={Users} tone="blue" label="Applied" value={applicants.length} onClick={() => setTab('applicants')} active={tab === 'applicants'} />
                <StatTile icon={UserCheck} tone="pink" label="Shortlisted" value={shortlisted} hint={campaign.totalSpots ? `of ${campaign.totalSpots} spots` : null} onClick={() => { setTab('applicants'); setPeople('shortlisted'); }} />
                <StatTile icon={Inbox} tone={toReview ? 'amber' : 'gray'} label="To review" value={toReview} hint={`${approvedCount} approved`} onClick={() => { setTab('deliverables'); setWorkFilter('review'); }} active={tab === 'deliverables'} />
            </div>

            <SegmentedTabs
                value={tab}
                onChange={(v) => { setTab(v); setChecked(new Set()); }}
                items={[
                    { value: 'applicants', label: 'Applicants', count: applicants.length },
                    { value: 'deliverables', label: 'Deliverables', count: toReview, highlight: toReview > 0 },
                ]}
            />

            <div className={cn(tab !== 'applicants' && 'hidden')}>{applicantsTab}</div>
            <div className={cn(tab !== 'deliverables' && 'hidden')}>{deliverablesTab}</div>

            <ConfirmSheet
                open={Boolean(confirm)}
                onClose={() => setConfirm(null)}
                title={confirm?.title}
                message={confirm?.message}
                confirmLabel={confirm?.confirmLabel}
                tone={confirm?.tone || 'accent'}
                onConfirm={async () => { await confirm?.run(); setConfirm(null); }}
            />
            <ChangesSheet
                open={Boolean(changes)}
                onClose={() => setChanges(null)}
                title={changes ? `${changes.entry.name || changes.entry.instagram || 'Creator'} · ${changes.task.title}` : ''}
                onSend={(reason) => review([changes], 'rejected', reason)}
            />
        </div>
    );
};

export default ReviewCampaign;

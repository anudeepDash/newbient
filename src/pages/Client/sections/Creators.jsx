import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import ArrowUpRight from '../../../icons/arrow-up-right';
import Check from '../../../icons/check';
import { cn } from '../../../lib/utils';
import { Avatar, Button, Card, Select } from '../../../components/admin/ui';
import { Spinner } from '../../../components/admin/campaigns/parts';
import { ChangesSheet } from '../../../components/admin/campaigns/ActionSheets';
import { countWords } from '../../../lib/clientDashboard';
import { reviewPath } from '../../../lib/pocApi';
import { Empty, Swipe, day } from '../parts';

/* Where one post is, in the client's words. */
const STATES = {
    submitted: { label: 'Waiting for you', dot: 'bg-amber-500', text: 'text-amber-800 dark:text-amber-300' },
    approved: { label: 'Approved', dot: 'bg-emerald-600 dark:bg-neon-green', text: 'text-emerald-700 dark:text-neon-green' },
    rejected: { label: 'You asked for changes', dot: 'bg-rose-500', text: 'text-rose-700 dark:text-rose-300' },
    none: { label: 'Not posted yet', dot: 'bg-black/20 dark:bg-white/25', text: 'text-gray-500 dark:text-zinc-400' },
};
const postUrl = (w) => w?.contentLink || w?.proofUrl;
const nameOf = (p) => p.name || (p.instagram ? `@${String(p.instagram).replace(/^@/, '')}` : 'Creator');

const CreatorCard = ({ person: p, tasks, waiting, canReview, busy, onApprove, onChanges }) => {
    const handle = String(p.instagram || '').replace(/^@/, '');
    return (
        <Card className={cn('flex flex-col overflow-hidden', waiting && '!border-amber-500 ring-1 ring-amber-500')}>
            <div className="flex items-center gap-4 p-4 sm:p-5">
                <Avatar src={p.photo} name={nameOf(p)} size={56} />
                <div className="min-w-0 flex-1">
                    <p className="truncate text-[18px] font-extrabold tracking-[-0.02em]">{nameOf(p)}</p>
                    {handle && <a href={`https://instagram.com/${encodeURIComponent(handle)}`} target="_blank" rel="noopener noreferrer" className="-my-1 inline-flex max-w-full items-center gap-1 py-1 text-[14px] font-semibold text-gray-600 hover:text-gray-900 dark:text-zinc-300 dark:hover:text-white"><span className="truncate">@{handle}</span><ArrowUpRight size={14} className="shrink-0" /></a>}
                    <p className="truncate text-[14px] text-gray-500 dark:text-zinc-400">{[p.followers ? `${countWords(p.followers)} followers` : '', p.city].filter(Boolean).join(' · ')}</p>
                </div>
            </div>
            {tasks.length > 0 && (
                <ul className="flex-1 divide-y divide-black/[0.05] border-t border-black/[0.05] dark:divide-white/[0.06] dark:border-white/[0.06]">
                    {tasks.map(t => {
                        const w = p.work[t.id];
                        const state = STATES[w?.status] || STATES.none;
                        const id = `${p.key}|${t.id}`;
                        return (
                            <li key={t.id} className="px-4 py-3 sm:px-5 sm:py-3.5">
                                <div className="flex min-h-11 items-center justify-between gap-3">
                                    <span className="min-w-0">
                                        <span className="block truncate text-[15px] font-bold">{t.title}</span>
                                        <span className={cn('flex items-center gap-1.5 text-[14px] font-semibold', state.text)}><span aria-hidden="true" className={cn('h-2 w-2 shrink-0 rounded-full', state.dot)} />{state.label}{state === STATES.none && t.deadline && day(t.deadline) ? `, due ${day(t.deadline)}` : ''}</span>
                                    </span>
                                    {postUrl(w) && <Button as="a" href={postUrl(w)} target="_blank" rel="noopener noreferrer">See post</Button>}
                                </div>
                                {canReview && w?.status === 'submitted' && (
                                    <div className="mt-3 grid grid-cols-2 gap-2">
                                        <Button onClick={() => onChanges(p, t)} disabled={Boolean(busy)} className="!px-2">Ask for changes</Button>
                                        <Button variant="primary" onClick={() => onApprove(p, t)} disabled={Boolean(busy)}>{busy === id ? <Spinner /> : <Check size={16} />} Approve</Button>
                                    </div>
                                )}
                            </li>
                        );
                    })}
                </ul>
            )}
        </Card>
    );
};

const Creators = ({ view, act, reload }) => {
    const [id, setId] = useState(view.campaigns[0]?.id);
    const [busy, setBusy] = useState('');
    const [changes, setChanges] = useState(null);
    const c = view.campaigns.find(x => x.id === id) || view.campaigns[0];
    if (!c) return <Empty icon="creators" title="No creators yet">Once creators are picked for your campaign, you’ll see them and their posts here.</Empty>;

    const canReview = view.me.approve && !view.me.preview && c.open;
    const review = async (person, task, status, reason = '') => {
        setBusy(`${person.key}|${task.id}`);
        const ok = await act('client-review-posts', { campaignId: c.id, reviews: [{ key: person.key, taskId: task.id, status, reason }] });
        if (ok) await reload();
        setBusy('');
        if (!ok) throw new Error('not saved'); // ChangesSheet stays open to retry
    };
    const has = (p, status) => c.tasks.filter(t => p.work[t.id]?.status === status).length;
    const count = (status) => c.creators.reduce((a, p) => a + has(p, status), 0);
    const followers = c.creators.reduce((a, p) => a + (p.followers || 0), 0);
    const counts = [
        [c.creators.length, c.creators.length === 1 ? 'creator' : 'creators'],
        followers > 0 && [countWords(followers), 'followers in all'],
        [count('approved'), count('approved') === 1 ? 'post approved' : 'posts approved'],
        [count('submitted'), 'waiting for you'],
    ].filter(Boolean);
    // Anyone with something to approve comes first.
    const people = [...c.creators].sort((a, b) => has(b, 'submitted') - has(a, 'submitted'));
    const Row = people.length <= 8 ? Swipe : 'div';
    return (
        <div className="space-y-9 max-sm:space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-4">
                <h1 className="min-w-0 break-words text-[26px] font-extrabold tracking-[-0.03em] sm:text-[32px]">{c.title}</h1>
                <div className="flex w-full flex-wrap gap-2 sm:w-auto">
                    {view.campaigns.length > 1 && <Select label="Campaign" value={c.id} onChange={setId} options={view.campaigns.map(x => ({ value: x.id, label: x.title }))} className="min-w-0 flex-1 sm:w-64" />}
                    {c.canPick && !view.me.preview && <Button as={Link} to={reviewPath(c.id)} variant="primary" className="max-sm:h-12 max-sm:w-full">Pick creators ({c.applied} applied)</Button>}
                </div>
            </div>
            {c.creators.length === 0 ? <Empty icon="creators" title="Nobody picked yet">The team is choosing creators for this campaign.</Empty> : (
                <>
                    <Card className="grid grid-cols-2 gap-x-6 gap-y-4 p-4 sm:gap-y-5 sm:p-7 lg:grid-cols-4">
                        {counts.map(([n, label]) => <p key={label} className="min-w-0"><span className="block text-[24px] font-extrabold leading-tight tracking-[-0.03em] sm:text-[34px]">{n}</span><span className="text-[14px] text-gray-500 dark:text-zinc-400">{label}</span></p>)}
                    </Card>
                    {/* Past a handful, swiping through everyone is slower than scrolling. */}
                    <Row label="Creators" item={people.length <= 8 ? 'max-sm:[&>*]:w-[90%]' : undefined} className="sm:grid sm:gap-4 md:grid-cols-2 xl:grid-cols-3 max-sm:[&:not([tabindex])]:grid max-sm:gap-4">
                        {people.map(p => <CreatorCard key={p.key} person={p} tasks={c.tasks} waiting={has(p, 'submitted') > 0} canReview={canReview} busy={busy} onApprove={(person, task) => review(person, task, 'approved').catch(() => {})} onChanges={(person, task) => setChanges({ person, task })} />)}
                    </Row>
                </>
            )}
            <ChangesSheet open={Boolean(changes)} onClose={() => setChanges(null)} title={changes ? `${nameOf(changes.person)} · ${changes.task.title}` : ''} onSend={(reason) => review(changes.person, changes.task, 'rejected', reason)} />
        </div>
    );
};

export default Creators;

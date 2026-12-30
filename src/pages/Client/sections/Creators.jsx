import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { Avatar, Button, Card, Select } from '../../../components/admin/ui';
import { Spinner } from '../../../components/admin/campaigns/parts';
import { ChangesSheet } from '../../../components/admin/campaigns/ActionSheets';
import { countWords } from '../../../lib/clientDashboard';
import { reviewPath } from '../../../lib/pocApi';
import { Empty, Heading } from '../parts';

const Creators = ({ view, act, reload }) => {
    const [id, setId] = useState(view.campaigns[0]?.id);
    const [busy, setBusy] = useState('');
    const [changes, setChanges] = useState(null);
    const c = view.campaigns.find(x => x.id === id) || view.campaigns[0];
    if (!c) return <Empty icon="creators" title="No creators yet">Once creators are picked for your campaign, you’ll see them and their posts here.</Empty>;

    const posts = c.creators.flatMap(p => c.tasks.filter(t => p.work[t.id]).map(t => ({ id: `${p.key}|${t.id}`, person: p, task: t, work: p.work[t.id] })));
    const waiting = posts.filter(p => p.work.status === 'submitted');
    const postUrl = (w) => w.contentLink || w.proofUrl;
    const canReview = view.me.approve && !view.me.preview && c.open;
    const review = async (post, status, reason = '') => {
        setBusy(post.id);
        const ok = await act('client-review-posts', { campaignId: c.id, reviews: [{ key: post.person.key, taskId: post.task.id, status, reason }] });
        if (ok) await reload();
        setBusy('');
        if (!ok) throw new Error('not saved'); // ChangesSheet stays open to retry
    };
    const name = (p) => p.name || (p.instagram ? `@${p.instagram}` : 'Creator');
    return (
        <div className="space-y-8">
            {view.campaigns.length > 1 && <Select label="Campaign" value={c.id} onChange={setId} options={view.campaigns.map(x => ({ value: x.id, label: x.title }))} className="w-full" />}
            {c.canPick && !view.me.preview && <Button as={Link} to={reviewPath(c.id)} variant="primary" className="h-12 w-full">Pick creators ({c.applied} applied)</Button>}
            {waiting.length > 0 && (
                <section>
                    <Heading>Posts to approve</Heading>
                    <div className="space-y-3">
                        {waiting.map(p => (
                            <Card key={p.id} className="p-4">
                                <div className="flex items-center gap-3.5">
                                    <Avatar src={p.person.photo} name={name(p.person)} size={44} />
                                    <span className="min-w-0 flex-1"><span className="block truncate text-[16px] font-bold">{name(p.person)}</span><span className="block truncate text-[14px] text-gray-500 dark:text-zinc-400">{p.task.title}</span></span>
                                    {postUrl(p.work) && <Button as="a" href={postUrl(p.work)} target="_blank" rel="noopener noreferrer">See post</Button>}
                                </div>
                                {canReview && (
                                    <div className="mt-4 grid grid-cols-2 gap-2">
                                        <Button onClick={() => setChanges(p)} disabled={Boolean(busy)} className="h-12">Ask for changes</Button>
                                        <Button variant="primary" onClick={() => review(p, 'approved').catch(() => {})} disabled={Boolean(busy)} className="h-12">{busy === p.id && <Spinner />} Approve</Button>
                                    </div>
                                )}
                            </Card>
                        ))}
                    </div>
                </section>
            )}
            <section>
                <Heading>{view.campaigns.length > 1 ? 'Creators' : c.title}</Heading>
                {c.creators.length === 0 ? <Empty icon="creators" title="Nobody picked yet">The team is choosing creators for this campaign.</Empty> : (
                    <Card className="divide-y divide-black/[0.05] dark:divide-white/[0.06]">
                        {c.creators.map(p => {
                            const sent = posts.filter(x => x.person === p && x.work.status !== 'submitted' && postUrl(x.work));
                            const handle = String(p.instagram || '').replace(/^@/, '');
                            const who = <><Avatar src={p.photo} name={name(p)} size={44} /><span className="min-w-0 flex-1"><span className="block truncate text-[16px] font-bold">{name(p)}</span><span className="block truncate text-[14px] text-gray-500 dark:text-zinc-400">{[p.followers ? `${countWords(p.followers)} followers` : '', p.city].filter(Boolean).join(' · ')}</span></span></>;
                            return (
                                <div key={p.key} className="flex items-center gap-2 px-4 py-3.5">
                                    {handle ? <a href={`https://instagram.com/${encodeURIComponent(handle)}`} target="_blank" rel="noopener noreferrer" className="flex min-w-0 flex-1 items-center gap-3.5">{who}</a> : <span className="flex min-w-0 flex-1 items-center gap-3.5">{who}</span>}
                                    {sent.slice(0, 2).map(x => <Button key={x.id} as="a" size="sm" href={postUrl(x.work)} target="_blank" rel="noopener noreferrer" className="h-11 max-w-28" title={x.work.status === 'approved' ? 'Approved' : 'Changes asked'}><span className="truncate">{x.task.title}</span></Button>)}
                                </div>
                            );
                        })}
                    </Card>
                )}
            </section>
            <ChangesSheet open={Boolean(changes)} onClose={() => setChanges(null)} title={changes ? `${name(changes.person)} · ${changes.task.title}` : ''} onSend={(reason) => review(changes, 'rejected', reason)} />
        </div>
    );
};

export default Creators;

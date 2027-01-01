import React, { useEffect, useMemo, useState } from 'react';
import Copy from '../../icons/copy';
import Check from '../../icons/check';
import ExternalLink from '../../icons/external-link';
import { usePanelJob } from '../../lib/backgroundJobs';
import Sheet from './Sheet';
import CityInput from './CityInput';
import ThemedDate from './ThemedDate';
import { Button } from './ui';
import { Field, JobProgress, areaCls, fieldCls } from './uploads/UploadKit';
import { copyToClipboard } from '../../lib/clipboard';
import { bringsDetails, readShowList, showListPrompt } from '../../lib/showList';
import { showsApi } from '../../lib/showsApi';
import { useStore } from '../../lib/store';

/*
 * Listed shows → Add with Claude: copy a prompt for a city and some dates, paste
 * what Claude found, and add it as drafts (or live, for sure matches when
 * "Automatic" is on). The server opens each ticket page and compares, so the queue says which ones match and which need a look.
 */

const GROUP = 6;
const plus = (day, n) => new Date(Date.parse(`${day}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
const nice = (d) => (/^\d{4}-\d{2}-\d{2}$/.test(d) ? new Date(`${d}T00:00:00`).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' }) : 'No date');

const LeftOut = ({ list }) => (list.length > 0 && (
    <div>
        <p className="text-[14px] font-bold">Left out</p>
        <ul className="mt-1 space-y-1 text-[13px] text-gray-600 dark:text-zinc-400">{list.map((x, i) => <li key={i}>{x.title}: {x.why}</li>)}</ul>
    </div>
));

const ImportShowsSheet = ({ open, onClose, today: todayProp, have = [], listed = [], autoOn = false, onAdded }) => {
    const today = todayProp || new Date(Date.now() + 330 * 60000).toISOString().slice(0, 10);
    const [ask, setAsk] = useState({ city: '', from: today, to: plus(today, 30) });
    const [reply, setReply] = useState('');
    const [off, setOff] = useState([]);
    const { job, run } = usePanelJob({ open, key: 'import-shows' });
    const [result, setResult] = useState(null);     // { added, skipped, error }
    useEffect(() => {
        if (!open) return;
        setAsk(a => ({ city: a.city, from: today, to: plus(today, 30) }));
        setReply(''); setOff([]); setResult(null);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [open]);

    const read = useMemo(() => (reply.trim() ? readShowList(reply, today) : null), [reply, today]);
    const picked = (read?.shows || []).filter(s => !off.includes(s.ticketUrl));
    const copyPrompt = async () => {
        const ok = await copyToClipboard(showListPrompt({ ...ask, have }));
        useStore.getState().addToast(ok ? 'Prompt copied. Paste it into Claude.' : 'Couldn’t copy. Try again.', ok ? 'success' : 'error');
    };
    const importAll = async ({ count }) => {
        const out = { added: [], updated: [], skipped: [...read.skipped], error: '' };
        for (let i = 0; i < picked.length; i += GROUP) {
            count(i, picked.length, 'Checking ticket pages:');
            const r = await showsApi('admin-import', { shows: picked.slice(i, i + GROUP) }, { timeoutMs: 60000 });
            // What's already added stays: the same list can be pasted again, and those are skipped.
            if (!r.ok) { out.error = r.error; break; }
            out.added.push(...r.data.added);
            out.updated.push(...(r.data.updated || []));
            out.skipped.push(...r.data.skipped);
        }
        // The list behind takes them in whether or not this sheet is still open.
        if (out.added.length || out.updated.length) onAdded([...out.added, ...out.updated], out.added.length > 0);
        return out;
    };
    const add = () => run({
        title: `Adding ${picked.length} ${picked.length === 1 ? 'show' : 'shows'}`,
        work: importAll,
        onDone: setResult,
        onError: (err) => setResult({ added: [], updated: [], skipped: [], error: err.message }),
        retry: false,
        say: (out) => {
            const did = [out.added.length && `${out.added.length} added`, out.updated.length && `${out.updated.length} filled in`, out.skipped.length && `${out.skipped.length} left out`].filter(Boolean).join(', ') || 'Nothing new to add';
            return out.error ? { problem: true, text: `${did}. It stopped early: ${out.error} Paste the same list again to add the rest.` } : `${did}.`;
        },
    });
    const fills = picked.filter(s => bringsDetails(s) && listed.includes(s.ticketUrl)).length;
    const fresh = picked.length - fills;
    const addLabel = [fresh > 0 || !fills ? autoOn ? `Add ${fresh} ${fresh === 1 ? 'show' : 'shows'}` : `Add ${fresh} as ${fresh === 1 ? 'a draft' : 'drafts'}` : '', fills > 0 ? `${fresh > 0 ? 'fill' : 'Fill'} in ${fills} already listed` : ''].filter(Boolean).join(', ');
    const live = result?.added.filter(s => s.status === 'live').length || 0;
    const drafts = result?.added.filter(s => s.status !== 'live') || [];
    const matched = drafts.filter(s => s.check === 'match').length;

    return (
        <Sheet
            open={open}
            onClose={onClose}
            size="lg"
            title="Add shows with Claude"
            subtitle={autoOn ? 'Claude finds them. Sure matches go live, you check the rest' : 'Claude finds them, you check and publish'}
            footer={result ? <Button variant="accent" className="h-12 w-full" onClick={onClose}>{drafts.length ? 'Check them' : 'Close'}</Button>
                : job ? <JobProgress job={job} />
                    : read && <Button variant="accent" className="h-12 w-full" onClick={add} disabled={!picked.length}>{addLabel}</Button>}
        >
            {result ? (
                <div className="space-y-5">
                    {live > 0 && (
                        <p role="status" className="flex items-start gap-2 rounded-2xl bg-emerald-500/10 px-4 py-3 text-[14px] font-bold text-emerald-800 dark:text-emerald-300">
                            <Check size={17} className="mt-0.5 shrink-0" />
                            <span>{live === 1 ? '1 show matches its ticket page and is live.' : `${live} shows match their ticket pages and are live.`}</span>
                        </p>
                    )}
                    {drafts.length > 0 && (
                        <p role="status" className="flex items-start gap-2 rounded-2xl bg-emerald-500/10 px-4 py-3 text-[14px] font-bold text-emerald-800 dark:text-emerald-300">
                            <Check size={17} className="mt-0.5 shrink-0" />
                            <span>{drafts.length} added to “To check”. {autoOn ? 'Look at each one before it goes live.' : matched === drafts.length ? 'All match their ticket pages.' : `${matched} ${matched === 1 ? 'matches its' : 'match their'} ticket page. Look at the other ${drafts.length - matched} yourself.`}</span>
                        </p>
                    )}
                    {result.error && <p role="alert" className="text-[14px] font-semibold text-red-700 dark:text-red-300">It stopped early: {result.error} Paste the same list again to add the rest.</p>}
                    {result.updated.length > 0 && (
                        <p role="status" className="flex items-start gap-2 rounded-2xl bg-emerald-500/10 px-4 py-3 text-[14px] font-bold text-emerald-800 dark:text-emerald-300">
                            <Check size={17} className="mt-0.5 shrink-0" />
                            <span>{result.updated.length === 1 ? '1 show you already had is' : `${result.updated.length} shows you already had are`} filled in from {result.updated.length === 1 ? 'its ticket page' : 'their ticket pages'}. Songs are being found now, so keep this page open.</span>
                        </p>
                    )}
                    {!result.added.length && !result.updated.length && !result.error && <p className="text-[14px]">Nothing new to add.</p>}
                    <LeftOut list={result.skipped} />
                    {drafts.length > 0 && <p className="text-[13px] text-gray-500">Nobody sees drafts until you publish them.</p>}
                </div>
            ) : (
                <div className="space-y-6">
                    <section className="space-y-3">
                        <h3 className="text-[15px] font-bold">1. Ask Claude</h3>
                        <Field label="City"><CityInput value={ask.city} onChange={city => setAsk(a => ({ ...a, city }))} className={fieldCls} placeholder="Any big city" /></Field>
                        <div className="grid grid-cols-2 gap-3">
                            <Field label="From"><ThemedDate type="date" min={today} className={fieldCls} value={ask.from} onChange={e => setAsk(a => ({ ...a, from: e.target.value }))} /></Field>
                            <Field label="To"><ThemedDate type="date" min={ask.from || today} className={fieldCls} value={ask.to} onChange={e => setAsk(a => ({ ...a, to: e.target.value }))} /></Field>
                        </div>
                        <div className="flex gap-2">
                            <Button variant={reply ? 'secondary' : 'accent'} className="h-12 flex-1" onClick={copyPrompt} disabled={!ask.from || !ask.to}><Copy size={15} /> Copy the prompt</Button>
                            <Button as="a" href="https://claude.ai/new" target="_blank" rel="noopener noreferrer" variant="secondary" className="h-12">Open Claude <ExternalLink size={14} /></Button>
                        </div>
                        <p className="text-[13px] text-gray-500">Turn on web search in Claude first, or it can’t look anything up.</p>
                    </section>
                    <section className="space-y-3">
                        <h3 className="text-[15px] font-bold">2. Paste its answer</h3>
                        <textarea rows={reply ? 4 : 8} value={reply} onChange={e => { setReply(e.target.value); setOff([]); }} className={`${areaCls} font-mono text-[13px]`} aria-label="Claude’s answer" placeholder="Paste everything Claude replied" />
                        <label className="inline-flex h-11 cursor-pointer items-center gap-2 text-[14px] font-bold text-emerald-700 focus-within:underline dark:text-emerald-300">
                            Or choose the list file
                            <input type="file" accept=".json,.txt,application/json,text/plain" className="sr-only" onChange={async (e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) { setReply(await f.text()); setOff([]); } }} />
                        </label>
                    </section>
                    {read && (read.shows.length ? (
                        <section className="space-y-1">
                            <h3 className="text-[15px] font-bold">{read.shows.length} {read.shows.length === 1 ? 'show' : 'shows'} found</h3>
                            <ul className="divide-y divide-black/[0.06] dark:divide-white/[0.08]">
                                {read.shows.map(s => (
                                    <li key={s.ticketUrl}>
                                        <label className="flex cursor-pointer items-start gap-3 py-3">
                                            <input type="checkbox" checked={!off.includes(s.ticketUrl)} onChange={() => setOff(o => (o.includes(s.ticketUrl) ? o.filter(x => x !== s.ticketUrl) : [...o, s.ticketUrl]))} className="mt-0.5 h-5 w-5 shrink-0 accent-emerald-600" />
                                            <span className="min-w-0">
                                                <span className="block text-[14px] font-bold">{s.title}</span>
                                                <span className="block text-[13px] text-gray-500">{[nice(s.date), s.venue, s.city, s.free ? 'Free' : s.priceFrom ? `from ₹${s.priceFrom.toLocaleString('en-IN')}` : 'No price', s.platform].filter(Boolean).join(' · ')}</span>
                                                {listed.includes(s.ticketUrl) && <span className="block text-[13px] font-semibold text-emerald-700 dark:text-emerald-300">{bringsDetails(s) ? 'Already listed. Its page gets filled in.' : 'Already listed'}</span>}
                                            </span>
                                        </label>
                                    </li>
                                ))}
                            </ul>
                            <LeftOut list={read.skipped} />
                        </section>
                    ) : (
                        <p role="alert" className="rounded-xl bg-red-500/10 px-3 py-2.5 text-[13px] font-semibold text-red-700 dark:text-red-300">
                            {read.skipped.length ? `Nothing here can be added. ${read.skipped[0].title}: ${read.skipped[0].why}.` : 'There’s no list in that. Copy Claude’s whole reply, including the code block. If Claude said it can’t browse, turn on web search and ask again.'}
                        </p>
                    ))}
                </div>
            )}
        </Sheet>
    );
};

export default ImportShowsSheet;

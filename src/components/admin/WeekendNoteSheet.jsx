import React, { useCallback, useEffect, useState } from 'react';
import Sheet from './Sheet';
import { Button, Badge } from './ui';
import { callOutreach } from './campaigns/outreach/outreachApi';
import { askConfirm } from '../ui/askConfirm';
import { useStore } from '../../lib/store';

/*
 * Listed shows → Weekend note: who gets this week's WhatsApp note and what's in
 * it, before anyone presses Send (api/_lib/weekendNote.js). Nothing goes out by
 * itself. Untick a show to leave it out of everyone's note.
 */
const Line = ({ label, value }) => (value ? <li className="flex justify-between gap-3 py-1.5 text-[13px] text-gray-600 dark:text-zinc-400"><span>{label}</span><span className="font-bold tabular-nums">{value}</span></li> : null);

const WeekendNoteSheet = ({ open, onClose }) => {
    const [data, setData] = useState(null);
    const [off, setOff] = useState([]);
    const [error, setError] = useState('');
    const [busy, setBusy] = useState(false);
    const load = useCallback(async (exclude) => {
        const r = await callOutreach('weekend-note-preview', { exclude });
        if (r.ok) { setData(r.data); setError(''); } else setError(r.error);
    }, []);
    useEffect(() => { if (open) { setData(null); setOff([]); setError(''); load([]); } }, [open, load]);
    const toggle = (key) => { const next = off.includes(key) ? off.filter(k => k !== key) : [...off, key]; setOff(next); load(next); };

    const missing = data ? [1, 2, 3].filter(n => !data.live[n]) : [];
    const send = async () => {
        if (!(await askConfirm({ title: `Send the note to ${data.people} ${data.people === 1 ? 'person' : 'people'}?`, body: 'It goes out on WhatsApp now and can’t be taken back. Meta charges for each one.', confirmLabel: 'Send', cancelLabel: 'Not yet' }))) return;
        setBusy(true);
        const r = await callOutreach('weekend-note-send', { exclude: off, expect: data.people });
        setBusy(false);
        if (!r.ok) { setError(r.error); load(off).then(() => setError(r.error)); return; }
        useStore.getState().addToast(`${r.data.queued} on their way. See them in WhatsApp → Sent.`, 'success');
        onClose();
    };

    return (
        <Sheet
            open={open}
            onClose={onClose}
            title="Weekend note"
            subtitle="WhatsApp, only to people who asked for it in the app"
            footer={data && (
                <div className="w-full space-y-2">
                    {error && <p role="alert" className="text-[13px] font-semibold text-red-600 dark:text-red-300">{error}</p>}
                    <Button variant="accent" className="h-12 w-full" onClick={send} disabled={busy || !data.people || missing.length > 0}>{busy ? 'Sending…' : data.people ? `Send to ${data.people} ${data.people === 1 ? 'person' : 'people'}` : 'Nobody to send to'}</Button>
                </div>
            )}
        >
            {!data ? <p className="text-[14px] text-gray-500">{error || 'Working out who gets what…'}</p> : (
                <div className="space-y-6">
                    {missing.length > 0 && <p className="rounded-xl bg-amber-500/10 p-3 text-[13px] font-semibold text-amber-800 dark:text-amber-300">Meta has to approve the messages first. Submit weekend_note_1, _2 and _3 from WhatsApp → Templates. They switch on by themselves.</p>}
                    <section>
                        <h3 className="text-[15px] font-bold">Shows this weekend</h3>
                        {data.shows.length ? (
                            <ul className="mt-1 divide-y divide-black/[0.06] dark:divide-white/[0.08]">
                                {data.shows.map(s => (
                                    <li key={s.key}>
                                        <label className="flex cursor-pointer items-start gap-3 py-3">
                                            <input type="checkbox" checked={!off.includes(s.key)} onChange={() => toggle(s.key)} className="mt-0.5 h-5 w-5 shrink-0 accent-emerald-600" />
                                            <span className="min-w-0 flex-1">
                                                <span className="flex items-center gap-2 text-[14px] font-bold"><span className="truncate">{s.title}</span>{s.promoted && <Badge tone="amber">Promoted</Badge>}</span>
                                                <span className="block text-[13px] text-gray-500">{[s.when, s.where, s.price].filter(Boolean).join(' · ')}</span>
                                            </span>
                                            <span className="shrink-0 text-[13px] font-bold tabular-nums text-gray-500">{s.people} {s.people === 1 ? 'person' : 'people'}</span>
                                        </label>
                                    </li>
                                ))}
                            </ul>
                        ) : <p className="mt-1 text-[14px] text-gray-500">Nothing on sale from today to Sunday.</p>}
                    </section>
                    {data.sample && (
                        <section>
                            <h3 className="text-[15px] font-bold">What one person gets</h3>
                            <p className="text-[13px] text-gray-500">{[data.sample.city, ...(data.sample.types.length ? data.sample.types : ['all shows'])].join(', ')}</p>
                            <div className="mt-2 space-y-3 rounded-2xl bg-[#d9fdd3] p-4 text-[14px] leading-snug text-[#111b21]">
                                <p className="font-bold">This weekend near {data.sample.city}</p>
                                <p>Hi (first name), we picked {['one show', 'two shows', 'three shows'][data.sample.lines.length - 1]} for you:</p>
                                {data.sample.lines.map((l, i) => <p key={l}><b>{i + 1}.</b> {l}</p>)}
                                <p>You get this once a week because you asked for it on Newbi.</p>
                            </div>
                        </section>
                    )}
                    <section>
                        <h3 className="text-[15px] font-bold">Who gets it</h3>
                        <ul className="mt-1">
                            {data.cities.map(c => <Line key={c.name} label={c.name} value={c.count} />)}
                            <Line label="Nothing matches their picks this week" value={data.counts.nothing} />
                            <Line label="Already got this weekend’s note" value={data.counts.already} />
                            <Line label="Replied STOP or turned WhatsApp off" value={data.counts.stopped + data.counts.off} />
                            <Line label="No verified number" value={data.counts.noNumber} />
                        </ul>
                        <p className="mt-2 text-[12px] text-gray-500">{data.rate.sentToday} of {data.rate.dailyCap} WhatsApp messages used today. Anything over the limit waits for tomorrow, and nothing goes out after Sunday.</p>
                    </section>
                </div>
            )}
        </Sheet>
    );
};

export default WeekendNoteSheet;

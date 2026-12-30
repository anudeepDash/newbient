import React, { useEffect, useState } from 'react';
import Plus from '../../../icons/plus';
import ChevronRight from '../../../icons/chevron-right';
import Sheet from '../Sheet';
import { Button, SearchInput } from '../ui';
import LineupEditor from '../events/LineupEditor';
import { askConfirm } from '../../ui/askConfirm';
import { artistPhoto, artistRow, lineupProblem, spotifyArtistId } from '../../../lib/artists';
import { loadSavedArtists, removeSavedArtist, saveArtist, useSavedArtists } from '../../../lib/savedArtists';
import { sizedImage } from '../../../lib/image';
import { useStore } from '../../../lib/store';

/*
 * Artists saved with their photo, description, links and songs, to use again on
 * listed shows, ticket sales and campaigns. Changing one here also updates the
 * listed shows still using it; ticket sales and campaigns keep their own copy.
 */
const toast = (msg, tone = 'success') => useStore.getState().addToast(msg, tone);

const SavedArtistsSheet = ({ open, onClose, onShows }) => {
    const { artists, loaded, error } = useSavedArtists();
    const [search, setSearch] = useState('');
    const [editing, setEditing] = useState(null); // { key, rows }
    const [busy, setBusy] = useState(false);
    const [problem, setProblem] = useState('');
    useEffect(() => { if (open) { setEditing(null); setSearch(''); setProblem(''); } }, [open]);
    const edit = (a) => { setProblem(''); setEditing({ key: a?.key || '', rows: [artistRow(a)] }); };
    const q = search.trim().toLowerCase();
    const shown = artists.filter(a => !q || a.name.toLowerCase().includes(q));

    const save = async () => {
        const wrong = lineupProblem(editing.rows);
        if (wrong) { setProblem(wrong); return; }
        setBusy(true);
        const res = await saveArtist(editing.rows[0], editing.key);
        setBusy(false);
        if (!res.ok) { setProblem(res.error); return; }
        const n = res.data.shows.length;
        onShows?.(res.data.shows);
        toast(n ? `Saved, and updated on ${n} listed ${n === 1 ? 'show' : 'shows'}.` : 'Saved.');
        setEditing(null);
    };
    const remove = async () => {
        const name = editing.rows[0].name || 'this artist';
        if (!(await askConfirm({ title: `Remove ${name} from saved artists?`, body: 'Shows that already use them keep their photo, description and songs. New ones won’t fill in by themselves.', confirmLabel: 'Remove', cancelLabel: 'Keep', danger: true }))) return;
        const res = await removeSavedArtist(editing.key);
        if (!res.ok) { setProblem(res.error); return; }
        toast('Removed.');
        setEditing(null);
    };

    return (
        <Sheet
            open={open}
            onClose={editing ? () => setEditing(null) : onClose}
            title={!editing ? 'Saved artists' : editing.key ? 'Edit artist' : 'Add an artist'}
            subtitle={editing ? undefined : 'Used again whenever they’re on a show, a ticket sale or a campaign'}
            footer={editing ? (
                <div className="w-full space-y-2.5">
                    {problem && <p role="alert" className="text-[13px] font-semibold text-red-700 dark:text-red-300">{problem}</p>}
                    <div className="flex gap-2">
                        {editing.key && <Button variant="secondary" className="h-11" disabled={busy} onClick={remove}>Remove</Button>}
                        <Button variant="accent" className="h-11 flex-1" disabled={busy || !editing.rows[0]?.name.trim()} onClick={save}>{busy ? 'Saving…' : 'Save'}</Button>
                    </div>
                </div>
            ) : <Button variant="accent" className="h-11 w-full" onClick={() => edit(null)}><Plus size={14} /> Add an artist</Button>}
        >
            {editing ? (
                <LineupEditor single rows={editing.rows} onChange={fn => setEditing(e => ({ ...e, rows: fn(e.rows) }))} onBusyChange={setBusy} />
            ) : (
                <div className="space-y-4">
                    {artists.length > 6 && <SearchInput value={search} onChange={setSearch} placeholder="Search artists" />}
                    {error ? <p className="flex items-center justify-between gap-3 text-[14px] font-semibold text-red-700 dark:text-red-300"><span>{error}</span><Button variant="secondary" className="h-10" onClick={loadSavedArtists}>Try again</Button></p>
                        : !loaded ? <p className="text-[14px] text-gray-500">Loading…</p>
                            : !shown.length ? <p className="text-[14px] text-gray-500">{artists.length ? 'No one by that name.' : 'No one yet. Artists are kept here by themselves when you save a show, ticket sale or campaign.'}</p> : (
                                <ul className="divide-y divide-black/[0.06] dark:divide-white/[0.08]">
                                    {shown.map(a => (
                                        <li key={a.key}>
                                            <button type="button" onClick={() => edit(a)} className="flex w-full items-center gap-3 py-2.5 text-left">
                                                <span className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-full bg-black/5 text-[16px] font-black text-gray-600 dark:bg-white/10 dark:text-zinc-300">
                                                    {artistPhoto(a) ? <img src={sizedImage(artistPhoto(a), 160)} alt="" className="h-full w-full object-cover" /> : a.name.slice(0, 1).toUpperCase()}
                                                </span>
                                                <span className="min-w-0 flex-1">
                                                    <span className="block truncate text-[15px] font-bold">{a.name}</span>
                                                    <span className="block truncate text-[13px] text-gray-500">{[a.role, spotifyArtistId(a.spotify) ? 'Songs from Spotify' : a.songs?.length ? `${a.songs.length} ${a.songs.length === 1 ? 'song' : 'songs'}` : 'No songs', !artistPhoto(a) && 'no photo', !a.bio && 'no description'].filter(Boolean).join(' · ')}</span>
                                                </span>
                                                <ChevronRight size={17} className="shrink-0 text-gray-400" />
                                            </button>
                                        </li>
                                    ))}
                                </ul>
                            )}
                </div>
            )}
        </Sheet>
    );
};

export default SavedArtistsSheet;

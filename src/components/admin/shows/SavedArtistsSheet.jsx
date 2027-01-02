import React, { useEffect, useState } from 'react';
import Plus from '../../../icons/plus';
import ChevronRight from '../../../icons/chevron-right';
import Sheet from '../Sheet';
import { Button, ChipGroup, SearchInput } from '../ui';
import { Toggle, areaCls } from '../uploads/UploadKit';
import LineupEditor from '../events/LineupEditor';
import { askConfirm } from '../../ui/askConfirm';
import { ARTIST_TYPES, artistPhoto, artistRow, cleanListing, lineupProblem, spotifyArtistId } from '../../../lib/artists';
import { addArtistList, loadSavedArtists, readArtistList, removeSavedArtist, saveArtist, useSavedArtists } from '../../../lib/savedArtists';
import { sizedImage } from '../../../lib/image';
import { useStore } from '../../../lib/store';

/*
 * Artists saved with their photo, description, links and songs, to use again on
 * listed shows, ticket sales and campaigns. Changing one here also updates the
 * listed shows still using it; ticket sales and campaigns keep their own copy.
 *
 * "On the Artists page" puts one on app.newbi.live/artists, with how big they are
 * and their kind of music. "Add a list" takes many at once (api/_lib/artistDirectory.js):
 * it only adds, so what's already written here stays.
 */
const SIZE_LABEL = { big: 'Big name', medium: 'Medium' };
const LIST_FORMAT = '[{ "name": "…", "size": "big or medium", "type": "' + ARTIST_TYPES.join(' | ') + '", "bio": "two lines in our own words", "spotify": "their Spotify artist link", "instagram": "their handle" }]';
const toast = (msg, tone = 'success') => useStore.getState().addToast(msg, tone);

const SavedArtistsSheet = ({ open, onClose, onShows }) => {
    const { artists, loaded, error } = useSavedArtists();
    const [search, setSearch] = useState('');
    const [editing, setEditing] = useState(null); // { key, rows }
    const [busy, setBusy] = useState(false);
    const [problem, setProblem] = useState('');
    const [pasting, setPasting] = useState(null); // the pasted text, while adding a list
    useEffect(() => { if (open) { setEditing(null); setPasting(null); setSearch(''); setProblem(''); } }, [open]);
    const edit = (a) => { setProblem(''); setEditing({ key: a?.key || '', rows: [artistRow(a || undefined)], listing: cleanListing(a) }); };
    const setListing = (patch) => setEditing(e => ({ ...e, listing: { ...e.listing, ...patch } }));
    const addList = async () => {
        const { artists: list, error: wrong } = readArtistList(pasting);
        if (wrong) { setProblem(wrong); return; }
        setBusy(true);
        const res = await addArtistList(list);
        setBusy(false);
        if (!res.ok) { setProblem(res.error); return; }
        const left = res.skipped.length ? ` ${res.skipped.length} left out: ${res.skipped.slice(0, 3).map(x => `${x.name} (${x.why})`).join(', ')}${res.skipped.length > 3 ? '…' : ''}.` : '';
        toast(`${res.added.length} added, ${res.updated.length} filled in, ${res.same.length} already there.${res.shows ? ` ${res.shows} listed ${res.shows === 1 ? 'show' : 'shows'} filled in.` : ''}${left}`);
        setPasting(null);
        setProblem('');
    };
    const q = search.trim().toLowerCase();
    const shown = artists.filter(a => !q || a.name.toLowerCase().includes(q));

    const save = async () => {
        const wrong = lineupProblem(editing.rows);
        if (wrong) { setProblem(wrong); return; }
        setBusy(true);
        const res = await saveArtist({ ...editing.rows[0], ...editing.listing }, editing.key);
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
            onClose={editing ? () => setEditing(null) : pasting !== null ? () => { setPasting(null); setProblem(''); } : onClose}
            title={pasting !== null ? 'Add a list of artists' : !editing ? 'Saved artists' : editing.key ? 'Edit artist' : 'Add an artist'}
            subtitle={editing || pasting !== null ? undefined : 'Used again whenever they’re on a show, a ticket sale or a campaign'}
            footer={pasting !== null ? (
                <div className="w-full space-y-2.5">
                    {problem && <p role="alert" className="text-[13px] font-semibold text-red-700 dark:text-red-300">{problem}</p>}
                    <Button variant="accent" className="h-11 w-full" disabled={busy || !pasting.trim()} onClick={addList}>{busy ? 'Adding…' : 'Add to the Artists page'}</Button>
                </div>
            ) : editing ? (
                <div className="w-full space-y-2.5">
                    {problem && <p role="alert" className="text-[13px] font-semibold text-red-700 dark:text-red-300">{problem}</p>}
                    <div className="flex gap-2">
                        {editing.key && <Button variant="secondary" className="h-11" disabled={busy} onClick={remove}>Remove</Button>}
                        <Button variant="accent" className="h-11 flex-1" disabled={busy || !editing.rows[0]?.name.trim()} onClick={save}>{busy ? 'Saving…' : 'Save'}</Button>
                    </div>
                </div>
            ) : (
                <div className="flex w-full gap-2">
                    <Button variant="secondary" className="h-11 flex-1" onClick={() => { setProblem(''); setPasting(''); }}>Add a list</Button>
                    <Button variant="accent" className="h-11 flex-1" onClick={() => edit(null)}><Plus size={14} /> Add an artist</Button>
                </div>
            )}
        >
            {pasting !== null ? (
                <div className="space-y-3">
                    <p className="text-[14px] text-gray-600 dark:text-zinc-400">Paste a list of artists to put on the Artists page. It only adds: a photo, description or link already saved here stays as it is, and anyone you took off the page stays off.</p>
                    <textarea value={pasting} onChange={e => { setPasting(e.target.value); setProblem(''); }} rows={10} placeholder="Paste the list here" aria-label="The list of artists" className={areaCls} />
                    <p className="break-words text-[12px] text-gray-500">The format: <span className="font-mono">{LIST_FORMAT}</span></p>
                </div>
            ) : editing ? (
                <div className="space-y-5">
                    <LineupEditor single rows={editing.rows} onChange={fn => setEditing(e => ({ ...e, rows: fn(e.rows) }))} onBusyChange={setBusy} />
                    <div className="space-y-3 border-t border-black/[0.06] pt-4 dark:border-white/[0.08]">
                        <Toggle label="On the Artists page" hint="Shows them on app.newbi.live/artists with their description and links" checked={editing.listing.listed} onChange={listed => setListing({ listed })} />
                        {editing.listing.listed && (
                            <>
                                <ChipGroup label="How big they are" value={SIZE_LABEL[editing.listing.size || 'medium']} onChange={v => setListing({ size: v === SIZE_LABEL.big ? 'big' : 'medium' })} options={[SIZE_LABEL.big, SIZE_LABEL.medium]} />
                                <ChipGroup label="Kind of music" value={editing.listing.type} onChange={type => setListing({ type })} options={ARTIST_TYPES} />
                            </>
                        )}
                    </div>
                </div>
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
                                                    <span className="block truncate text-[13px] text-gray-500">{[a.role, spotifyArtistId(a.spotify) ? 'Songs from Spotify' : a.songs?.length ? `${a.songs.length} ${a.songs.length === 1 ? 'song' : 'songs'}` : 'No songs', !artistPhoto(a) && 'no photo', !a.bio && 'no description', a.listed && 'on the Artists page'].filter(Boolean).join(' · ')}</span>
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

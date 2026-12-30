import React, { useState } from 'react';
import Plus from '../../../icons/plus';
import Trash2 from '../../../icons/trash-2';
import ArrowUp from '../../../icons/arrow-up';
import ArrowDown from '../../../icons/arrow-down';
import Music from '../../../icons/music';
import X from '../../../icons/x';
import Upload from '../../../icons/upload';
import Star from '../../../icons/star';
import { Button } from '../ui';
import { fieldCls, areaCls } from '../uploads/UploadKit';
import SongList from '../../app/SongList';
import SpotifyLogo from '../../app/SpotifyLogo';
import { useStore } from '../../../lib/store';
import { cn } from '../../../lib/utils';
import { sizedImage } from '../../../lib/image';
import { MAX_ARTISTS, MAX_BIO, artistPhoto, artistRow, parseSpotify, spotifyArtistId } from '../../../lib/artists';
import { lookupSpotify } from '../../../lib/spotifyLookup';
import { findSongs } from '../../../lib/songLookup';
import { spotifyByName } from '../../../lib/spotifyMatch';
import { canSave, missingFrom, saveArtist, savedFor, useSavedArtists } from '../../../lib/savedArtists';

/*
 * The line-up editor, shared by ticket sales, campaigns and listed shows
 * (src/lib/artists.js). An artist can be saved with everything about them and used
 * again anywhere (src/lib/savedArtists.js). With an artist's Spotify page their photo
 * and top songs show by themselves; songs from Apple Music are for those without one. single: one artist, for editing a saved one.
 * rows are editor rows (artistRow); onChange takes a function of the latest
 * list, because photos finish uploading after other edits.
 */

const IconButton = ({ label, danger, children, ...props }) => (
    <button type="button" aria-label={label} title={label} {...props}
        className={cn('flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-gray-400 transition-colors disabled:opacity-25',
            danger ? 'hover:bg-red-500/10 hover:text-red-500' : 'hover:bg-black/5 hover:text-gray-700 dark:hover:bg-white/5 dark:hover:text-zinc-200')}>
        {children}
    </button>
);

const ArtistRow = ({ artist, index, count, busy, locked, single, saved, onSave, onPatch, onMove, onRemove, onUpload, onSpotify, onSongs }) => {
    const [songsBy, setSongsBy] = useState('');
    const songs = artist.songs || [];
    const extra = single ? null : missingFrom(artist, saved);
    const keep = !single && canSave(artist, saved);
    const text = (key, placeholder, label, extra) => (
        <input className={fieldCls} value={artist[key]} onChange={(e) => onPatch({ [key]: e.target.value })} placeholder={placeholder} aria-label={label} {...extra} />
    );
    const plain = { autoCapitalize: 'off', autoCorrect: 'off', spellCheck: false };
    const spotifyOk = Boolean(parseSpotify(artist.spotify));
    const onSpotifyPage = Boolean(spotifyArtistId(artist.spotify));
    return (
        <div className="rounded-2xl border border-black/[0.06] p-3 dark:border-white/[0.08]">
            <div className="flex items-center gap-3">
                <label className="relative flex h-16 w-16 shrink-0 cursor-pointer items-center justify-center overflow-hidden rounded-full bg-black/5 text-gray-400 dark:bg-white/5" aria-label="Photo">
                    {artistPhoto(artist) ? <img src={sizedImage(artistPhoto(artist), 160)} alt="" className="h-full w-full object-cover" /> : <Upload size={16} />}
                    {busy && <span className="absolute inset-0 flex items-center justify-center bg-black/40 text-[11px] font-bold text-white">…</span>}
                    <input type="file" accept="image/*" disabled={locked} className="absolute inset-0 opacity-0" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) onUpload(f); }} />
                </label>
                <p className="min-w-0 flex-1 truncate text-[14px] font-bold">{artist.name || `Artist ${index + 1}`}</p>
                {!single && <div className="flex shrink-0">
                    <IconButton label="Move up" onClick={() => onMove(-1)} disabled={index === 0}><ArrowUp size={15} /></IconButton>
                    <IconButton label="Move down" onClick={() => onMove(1)} disabled={index === count - 1}><ArrowDown size={15} /></IconButton>
                    <IconButton label="Remove" onClick={onRemove} danger><Trash2 size={15} /></IconButton>
                </div>}
            </div>
            {extra && (
                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-emerald-500/10 py-1.5 pl-3 pr-1.5">
                    <p className="text-[13px] font-semibold text-emerald-800 dark:text-emerald-300">You’ve saved {saved.name}</p>
                    <Button variant="secondary" className="h-10" disabled={locked} onClick={() => onPatch(extra)}>Fill in from saved</Button>
                </div>
            )}
            <div className="mt-3 grid gap-2 sm:grid-cols-3">
                {text('name', 'Name', 'Name', { maxLength: 80 })}
                {text('role', 'DJ · Headliner · Host', 'Role', { maxLength: 40 })}
                {text('instagram', '@instagram', 'Instagram', plain)}
            </div>
            <div className="mt-2 flex flex-col gap-2 sm:flex-row">
                {text('spotify', 'Spotify link: open.spotify.com/artist/…', 'Spotify link', { ...plain, inputMode: 'url' })}
                <Button variant="secondary" className="h-12 shrink-0" disabled={!spotifyOk || locked} onClick={onSpotify}>
                    <SpotifyLogo size={16} /> Fill from Spotify
                </Button>
            </div>
            {artist.spotify.trim() && !spotifyOk && (
                <p className="mt-1 text-[12px] font-semibold text-red-700 dark:text-red-400">Use the full link from Spotify (Share, then Copy link): an artist, track, album or playlist.</p>
            )}
            <textarea className={cn(areaCls, 'mt-2')} rows={2} maxLength={MAX_BIO} value={artist.bio} onChange={(e) => onPatch({ bio: e.target.value })} placeholder="A line or two about them (optional)" aria-label="About the artist" />
            {onSpotifyPage ? (
                <p className="mt-2 flex items-center gap-2 text-[13px] font-semibold text-emerald-700 dark:text-emerald-300"><SpotifyLogo size={15} /> Their photo and top songs come from Spotify.</p>
            ) : <>
            <div className="mt-2 flex flex-col gap-2 sm:flex-row">
                <input className={fieldCls} value={songsBy} onChange={(e) => setSongsBy(e.target.value)} placeholder="Songs: uses the name above, or paste their Apple Music link" aria-label="Find songs by" {...plain} />
                <Button variant="secondary" className="h-12 shrink-0" disabled={locked || !(songsBy.trim() || artist.name.trim())} onClick={() => onSongs(songsBy.trim() || artist.name.trim())}>
                    <Music size={16} /> {songs.length ? 'Find again' : 'Find songs'}
                </Button>
            </div>
            {songs.length > 0 && (
                <div className="mt-2 rounded-xl border border-black/[0.06] px-3 py-1 dark:border-white/[0.08]">
                    <SongList songs={songs} action={(i) => (
                        <IconButton label={`Remove ${songs[i].title}`} danger onClick={() => onPatch({ songs: songs.filter((_, j) => j !== i) })}><X size={15} /></IconButton>
                    )} />
                    <p className="pb-2 text-[12px] text-gray-500">Play one to check it’s the right artist. Visitors hear 30-second previews on the page.</p>
                </div>
            )}
            </>}
            {keep && (
                <Button variant="ghost" className="mt-2 h-11" disabled={locked} onClick={onSave}><Star size={15} /> {saved ? 'Update saved artist' : 'Save artist for next time'}</Button>
            )}
        </div>
    );
};

const LineupEditor = ({ rows, onChange, onBusyChange, single = false }) => {
    const { artists: savedArtists } = useSavedArtists();
    const addToast = useStore(s => s.addToast);
    const [busyId, setBusyId] = useState('');
    const patch = (id, values) => onChange(list => list.map(a => (a.id === id ? { ...a, ...values } : a)));
    const move = (i, dir) => onChange((list) => {
        const next = [...list];
        const [row] = next.splice(i, 1);
        next.splice(i + dir, 0, row);
        return next;
    });

    // One upload or lookup at a time; the form can't be saved until it's done.
    const run = async (id, title, work) => {
        setBusyId(id);
        onBusyChange?.(true);
        try {
            await work();
        } catch (err) {
            console.error(err);
            addToast('Check your connection and try again.', 'error', { title });
        } finally {
            setBusyId('');
            onBusyChange?.(false);
        }
    };
    const store = async (id, file) => {
        const url = await useStore.getState().uploadFile(file);
        if (!url) throw new Error('No URL');
        patch(id, { image: url });
    };
    const upload = (id, file) => {
        if (!file.type?.startsWith('image/')) { addToast('Pick an image file, like a JPG or PNG.', 'warning'); return; }
        run(id, 'Image not uploaded', () => store(id, file));
    };
    const loadSongs = async (id, by) => {
        const { songs } = await findSongs(by);
        if (songs.length) patch(id, { songs });
        return songs.length;
    };
    // Their Spotify page first; songs from Apple Music only when there isn't one we can be sure of.
    const songsFor = (id, by) => run(id, 'Songs not found', async () => {
        const link = /^https?:/i.test(by) ? '' : await spotifyByName(by).catch(() => '');
        if (link) { patch(id, { spotify: link }); return; }
        if (!await loadSongs(id, by)) addToast('Check the spelling, or paste the artist’s Apple Music link.', 'warning', { title: 'No songs found' });
    });
    // Fills only what's empty, songs included. A track, album or playlist has its own title and cover, so its title isn't used as the name.
    const fromSpotify = (artist) => run(artist.id, 'Couldn’t read that Spotify link', async () => {
        const { title, file } = await lookupSpotify(artist.spotify);
        const isArtist = parseSpotify(artist.spotify)?.type === 'artist';
        if (title && isArtist) {
            onChange(list => list.map(a => (a.id === artist.id && !a.name.trim() ? { ...a, name: title } : a)));
        }
        // An artist's page brings its own photo and top songs. A song or album has only its cover.
        if (isArtist) return;
        if (file && !artist.image) await store(artist.id, file);
        else if (!file && !artist.image) addToast('Spotify had no picture for this link. Upload one instead.', 'warning');
    });

    const keepArtist = (artist) => run(artist.id, 'Artist not saved', async () => {
        const res = await saveArtist(artist);
        if (!res.ok) { addToast(res.error, 'error', { title: 'Artist not saved' }); return; }
        const n = res.data.shows.length;
        addToast(n ? `${artist.name} is saved, and updated on ${n} listed ${n === 1 ? 'show' : 'shows'}.` : `${artist.name} is saved for next time.`, 'success');
    });

    return (
        <div className="space-y-3">
            {rows.map((a, i) => (
                <ArtistRow key={a.id} artist={a} index={i} count={rows.length} busy={busyId === a.id} locked={Boolean(busyId)}
                    single={single} saved={savedFor(savedArtists, a.name)} onSave={() => keepArtist(a)}
                    onPatch={(values) => patch(a.id, values)}
                    onMove={(dir) => move(i, dir)}
                    onRemove={() => onChange(list => list.filter(x => x.id !== a.id))}
                    onUpload={(f) => upload(a.id, f)}
                    onSpotify={() => fromSpotify(a)}
                    onSongs={(by) => songsFor(a.id, by)} />
            ))}
            {!rows.length && <p className="text-[13px] text-gray-500">No one added. The line-up is hidden until you add someone.</p>}
            {!single && rows.length < MAX_ARTISTS && (
                <Button variant="secondary" className="h-11" onClick={() => onChange(list => [...list, artistRow()])}><Plus size={14} /> Add artist</Button>
            )}
        </div>
    );
};

export default LineupEditor;

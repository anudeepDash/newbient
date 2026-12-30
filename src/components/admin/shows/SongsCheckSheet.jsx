import React, { useMemo, useState } from 'react';
import Sheet from '../Sheet';
import { Button } from '../ui';
import SongList from '../../app/SongList';
import { showsApi } from '../../../lib/showsApi';
import { useStore } from '../../../lib/store';
import { spotifyArtistId } from '../../../lib/artists';
import { artistsOf } from './fillArtists';

/*
 * Songs found by an artist's name alone: play one, say if it's them. Right ones
 * go on the show's page, wrong ones are dropped. An artist on several shows is
 * asked about once.
 */
export const unsureArtists = (shows) => {
    const all = new Map();
    shows.forEach(s => artistsOf(s).filter(a => a.unsure && a.songs?.length && !spotifyArtistId(a.spotify)).forEach((a) => {
        const key = a.name.toLowerCase();
        all.set(key, { ...a, shows: [...(all.get(key)?.shows || []), s] });
    }));
    return [...all.values()];
};

const SongsCheckSheet = ({ open, onClose, shows, onSaved }) => {
    const [busy, setBusy] = useState('');
    const list = useMemo(() => unsureArtists(shows), [shows]);
    const answer = async (a, ok) => {
        setBusy(a.name);
        for (const s of a.shows) {
            const res = await showsApi('admin-songs', { id: s.id, name: a.name, ok });
            if (res.ok) onSaved(res.data.show);
            else { useStore.getState().addToast(res.error, 'error'); break; }
        }
        setBusy('');
    };
    return (
        <Sheet open={open} onClose={onClose} title="Check the songs" subtitle="Play one. Is it the artist on this show?">
            {!list.length ? <p className="text-[14px]">All checked.</p> : (
                <ul className="space-y-4">
                    {list.map(a => (
                        <li key={a.name} className="rounded-2xl border border-black/[0.06] p-4 dark:border-white/[0.08]">
                            <p className="text-[16px] font-bold">{a.name}</p>
                            <p className="mt-0.5 text-[13px] text-gray-500">{[a.role, a.shows.map(s => s.title).join(', ')].filter(Boolean).join(' · ')}</p>
                            <div className="mt-2"><SongList songs={a.songs} /></div>
                            <div className="mt-2 flex gap-2">
                                <Button variant="secondary" className="h-11 flex-1" disabled={Boolean(busy)} onClick={() => answer(a, false)}>Someone else</Button>
                                <Button variant="accent" className="h-11 flex-1" disabled={Boolean(busy)} onClick={() => answer(a, true)}>{busy === a.name ? 'Saving…' : 'That’s them'}</Button>
                            </div>
                        </li>
                    ))}
                </ul>
            )}
        </Sheet>
    );
};

export default SongsCheckSheet;

import React, { useEffect, useState, useSyncExternalStore } from 'react';
import Play from 'lucide-react/dist/esm/icons/play';
import Pause from 'lucide-react/dist/esm/icons/pause';
import { cn } from '../../lib/utils';
import { useT } from '../../i18n';

/*
 * An artist's songs, each with a play button: Apple Music's 30-second previews
 * (src/lib/artists.js). Nothing is fetched from Apple until Play is tapped.
 * There is one player for the whole page, so a new song stops the last one.
 */

let audio = null;
let state = { url: '', playing: false, progress: 0, failed: '' };
const listeners = new Set();
const update = (patch) => { state = { ...state, ...patch }; listeners.forEach(l => l()); };
const subscribe = (l) => { listeners.add(l); return () => listeners.delete(l); };

const player = () => {
    if (audio) return audio;
    audio = new Audio();
    audio.preload = 'none';
    audio.addEventListener('timeupdate', () => update({ progress: audio.duration ? audio.currentTime / audio.duration : 0 }));
    audio.addEventListener('ended', () => update({ playing: false, progress: 0 }));
    // Paused from outside: a phone call, headphones out, the lock screen.
    audio.addEventListener('pause', () => update({ playing: false }));
    audio.addEventListener('play', () => update({ playing: true }));
    return audio;
};

const toggle = (url) => {
    const a = player();
    if (state.url === url && state.playing) { a.pause(); return; }
    if (state.url !== url || state.failed) a.src = url;
    update({ url, playing: true, failed: '', progress: state.url === url ? state.progress : 0 });
    a.play().catch((err) => {
        // AbortError: another song was tapped before this one started.
        if (err?.name !== 'AbortError' && state.url === url) update({ playing: false, failed: url });
    });
};

const stop = (urls) => { if (audio && urls.includes(state.url)) audio.pause(); };


/** action(i): something extra at the end of a row (the admin's remove button). */
const SongList = ({ songs, action }) => {
    const t = useT();
    const now = useSyncExternalStore(subscribe, () => state, () => state);
    // Leaving the page stops the music.
    const [mounted] = useState(() => ({ songs }));
    mounted.songs = songs;
    useEffect(() => () => stop(mounted.songs.map(s => s.preview)), [mounted]);

    const store = songs.find(s => s.preview === now.url)?.link || songs.find(s => s.link)?.link;

    return (
        <div>
            <ol>
                {songs.map((s, i) => {
                    const current = now.url === s.preview;
                    const playing = current && now.playing;
                    const Icon = playing ? Pause : Play;
                    return (
                        <li key={s.preview} className="flex min-h-[48px] items-center gap-2.5">
                            <span className="w-4 shrink-0 text-[13px] tabular-nums text-gray-500 dark:text-zinc-400">{i + 1}</span>
                            <span className="min-w-0 flex-1">
                                {s.link
                                    ? <a href={s.link} target="_blank" rel="noopener noreferrer" className={cn('block truncate text-[14.5px] hover:underline', current ? 'font-bold text-gray-900 dark:text-white' : 'font-medium text-gray-700 dark:text-zinc-300')}>{s.title}</a>
                                    : <span className="block truncate text-[14.5px] font-medium text-gray-700 dark:text-zinc-300">{s.title}</span>}
                                {now.failed === s.preview && <span className="block text-[12px] text-red-600 dark:text-red-400">{t('This song won’t play right now.')}</span>}
                            </span>
                            <button type="button" onClick={() => toggle(s.preview)} aria-label={t(playing ? 'Pause {name}' : 'Play {name}', { name: s.title })}
                                className="relative flex h-11 w-11 shrink-0 items-center justify-center">
                                <span className={cn('flex h-9 w-9 items-center justify-center rounded-full transition-colors', playing ? 'bg-neon-green text-black' : 'bg-black/[0.07] text-gray-900 dark:bg-white/[0.1] dark:text-white')}>
                                    <Icon size={15} fill="currentColor" className={playing ? undefined : 'ml-0.5'} />
                                </span>
                                {current && now.progress > 0 && (
                                    <svg viewBox="0 0 44 44" className="pointer-events-none absolute inset-0 -rotate-90 text-emerald-600 dark:text-neon-green" aria-hidden="true">
                                        <circle cx="22" cy="22" r="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" pathLength="1" strokeDasharray={`${now.progress} 1`} />
                                    </svg>
                                )}
                            </button>
                            {action?.(i)}
                        </li>
                    );
                })}
            </ol>
            {/* Apple's terms for the previews: a link to the music there, and this credit, next to them. */}
            <div className="flex flex-wrap items-center justify-between gap-x-3 pb-1">
                {store && <a href={store} target="_blank" rel="noopener noreferrer" className="flex min-h-[40px] items-center text-[13px] font-bold text-gray-900 hover:underline dark:text-white">{t('Listen on Apple Music')}</a>}
                <p className="text-[11.5px] text-gray-500 dark:text-zinc-400">{t('Previews provided courtesy of iTunes')}</p>
            </div>
        </div>
    );
};

export default SongList;

import React, { useState } from 'react';
import Instagram from '../../icons/instagram';
import ChevronRight from '../../icons/chevron-right';
import Play from '../../icons/play';
import SongList from './SongList';
import Sheet from './Sheet';
import SpotifyLogo from './SpotifyLogo';
import { Button } from './controls';
import { cn } from '../../lib/utils';
import { sizedImage } from '../../lib/image';
import { artistPhoto, cleanLineup, spotifyArtistId, spotifyEmbed } from '../../lib/artists';
import { useT } from '../../i18n';

/*
 * The line-up on ticket pages, listed shows and campaigns (src/lib/artists.js).
 * An artist with their own Spotify page gets a card with their photo and Spotify's
 * player, which lists their top songs. One without gets the songs picked for them
 * (SongList), if any. Several cards swipe sideways. The others are a row of photos:
 * one with a bio or a Spotify link opens a sheet; one with only an Instagram goes
 * straight there, as before.
 *
 * Spotify's player sets Spotify's own cookies, so it never loads by itself, only
 * on a tap, whatever someone chose for embedded videos. One tap opens it for every
 * artist on the page.
 */

const Photo = ({ artist, className, px = 160 }) => {
    const src = artistPhoto(artist);
    const [failed, setFailed] = useState('');
    return (
    <span className={cn('flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-gradient-to-br from-emerald-400/30 to-sky-400/30 font-black text-gray-700 ring-1 ring-black/[0.06] dark:text-zinc-200 dark:ring-white/[0.1]', className)}>
        {src && failed !== src ? <img src={sizedImage(src, px)} alt="" className="h-full w-full object-cover" loading="lazy" onError={() => setFailed(src)} /> : artist.name.slice(0, 1).toUpperCase()}
    </span>
    );
};

const instagramUrl = (a) => (a.instagram ? `https://instagram.com/${a.instagram}` : null);
const hasMore = (a) => Boolean(a.bio || a.spotify);

const SpotifyPlayer = ({ artist }) => {
    const t = useT();
    const [playing, setPlaying] = useState(false);
    const embed = spotifyEmbed(artist.spotify);
    if (!embed) return null;
    if (playing) {
        return (
            <iframe
                src={embed.src}
                title={t('{name} on Spotify', { name: artist.name })}
                height={embed.height}
                className="w-full rounded-xl border-0"
                allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture"
            />
        );
    }
    return (
        <div className="space-y-2">
            <Button className="w-full" icon={Play} onClick={() => setPlaying(true)}>{t('Play here')}</Button>
            <p className="text-center text-[12px] text-gray-600 dark:text-zinc-400">{t('Loads Spotify’s player, which sets its own cookies.')}</p>
        </div>
    );
};

const ArtistSheet = ({ artist, open, onClose }) => {
    const t = useT();
    if (!artist) return null;
    const ig = instagramUrl(artist);
    return (
        <Sheet open={open} onClose={onClose} title={artist.name} subtitle={artist.role || undefined}>
            <div className="space-y-5 pb-2">
                <Photo artist={artist} px={320} className="mx-auto h-32 w-32 text-[40px]" />
                {artist.bio && <p className="whitespace-pre-line text-[15px] leading-relaxed text-gray-700 dark:text-zinc-300">{artist.bio}</p>}
                {!artist.songs.length && !spotifyArtistId(artist.spotify) && <SpotifyPlayer key={artist.spotify} artist={artist} />}
                {(artist.spotify || ig) && (
                    <div className="flex flex-wrap gap-2">
                        {artist.spotify && <Button className="flex-1" variant="secondary" icon={SpotifyLogo} href={artist.spotify} target="_blank" rel="noopener noreferrer">Spotify</Button>}
                        {ig && <Button className="flex-1" variant="secondary" icon={Instagram} href={ig} target="_blank" rel="noopener noreferrer">Instagram</Button>}
                    </div>
                )}
            </div>
        </Sheet>
    );
};

/* Their top songs, in Spotify's own player. Before the tap it's ours: nothing is asked of Spotify. */
const TopSongs = ({ artist, open, onOpen }) => {
    const t = useT();
    if (open) {
        return (
            <iframe
                src={`https://open.spotify.com/embed/artist/${spotifyArtistId(artist.spotify)}`}
                title={t('{name} on Spotify', { name: artist.name })}
                height={352}
                loading="lazy"
                className="w-full rounded-xl border-0"
                allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture"
            />
        );
    }
    return (
        <div className="flex h-full flex-col justify-center gap-2.5 py-2">
            <button type="button" onClick={onOpen} className="flex w-full items-center gap-3.5 rounded-2xl bg-black/[0.05] p-3.5 text-left transition-colors hover:bg-black/[0.08] dark:bg-white/[0.07] dark:hover:bg-white/[0.1]">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-neon-green text-black"><Play size={18} fill="currentColor" className="ml-0.5" /></span>
                <span className="min-w-0 flex-1">
                    <span className="block text-[15.5px] font-bold text-gray-900 dark:text-white">{t('Play top songs')}</span>
                    <span className="mt-0.5 flex items-center gap-1.5 text-[13px] text-gray-600 dark:text-zinc-400"><SpotifyLogo size={14} /> {t('On Spotify')}</span>
                </span>
            </button>
            <p className="text-[12px] leading-snug text-gray-600 dark:text-zinc-400">{t('Loads Spotify’s player, which sets its own cookies.')}</p>
        </div>
    );
};

/* Photo, name and "About artist" beside the songs (above them on a phone). */
const SongCard = ({ artist, onAbout, playing, onPlay, className }) => {
    const t = useT();
    const about = Boolean(artist.bio || artist.spotify || artist.instagram);
    return (
        <li className={cn('flex flex-col gap-4 rounded-3xl bg-white/70 p-4 ring-1 ring-inset ring-black/[0.07] dark:bg-white/[0.04] dark:ring-white/[0.08] sm:flex-row', className)}>
            <div className="flex shrink-0 items-center gap-3.5 sm:w-[132px] sm:flex-col sm:items-start sm:gap-3">
                <Photo artist={artist} px={320} className="h-20 w-20 rounded-2xl text-[28px] sm:h-[132px] sm:w-[132px]" />
                <div className="min-w-0">
                    <p className="line-clamp-2 break-words text-[17px] font-bold leading-tight text-gray-900 dark:text-white">{artist.name}</p>
                    {artist.role && <p className="mt-0.5 line-clamp-2 text-[13px] text-gray-600 dark:text-zinc-400">{artist.role}</p>}
                    {about && (
                        <button type="button" onClick={onAbout} className="-mb-2 flex min-h-[44px] items-center gap-0.5 text-[13.5px] font-bold text-gray-900 dark:text-white">
                            {t('About artist')} <ChevronRight size={15} />
                        </button>
                    )}
                </div>
            </div>
            <div className="min-w-0 flex-1 border-t border-black/[0.07] pt-2 dark:border-white/[0.08] sm:border-l sm:border-t-0 sm:pl-4 sm:pt-0">
                {spotifyArtistId(artist.spotify) ? <TopSongs artist={artist} open={playing} onOpen={onPlay} /> : <SongList songs={artist.songs} />}
            </div>
        </li>
    );
};

const ArtistLineup = ({ lineup }) => {
    const t = useT();
    const [shown, setShown] = useState(null);
    const [open, setOpen] = useState(false);
    const [playing, setPlaying] = useState(false);
    const all = cleanLineup(lineup);
    if (!all.length) return null;
    const plays = (a) => Boolean(spotifyArtistId(a.spotify) || a.songs.length);
    const withSongs = all.filter(plays);
    const artists = all.filter(a => !plays(a));
    const show = (a) => { setShown(a); setOpen(true); };
    const solo = artists.length === 1 && hasMore(artists[0]) ? artists[0] : null;

    return (
        <div className="space-y-4">
            {withSongs.length > 0 && (
                <ul className="flex snap-x snap-mandatory gap-3 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                    {withSongs.map((a, i) => (
                        <SongCard key={`${a.name}-${i}`} artist={a} onAbout={() => show(a)} playing={playing} onPlay={() => setPlaying(true)} className={cn('shrink-0 snap-start', withSongs.length > 1 ? 'w-[88%]' : 'w-full')} />
                    ))}
                </ul>
            )}
            {artists.length > 0 && (solo ? (
                <button type="button" onClick={() => show(solo)}
                    className="flex w-full items-center gap-3.5 rounded-2xl bg-white/70 p-3.5 text-left ring-1 ring-inset ring-black/[0.07] transition-colors hover:bg-white dark:bg-white/[0.04] dark:ring-white/[0.08] dark:hover:bg-white/[0.07]">
                    <Photo artist={solo} className="h-16 w-16 text-[22px]" />
                    <span className="min-w-0 flex-1">
                        <span className="block truncate text-[16px] font-bold text-gray-900 dark:text-white">{solo.name}</span>
                        {(solo.role || solo.bio) && <span className="mt-0.5 line-clamp-2 text-[13px] leading-snug text-gray-600 dark:text-zinc-400">{solo.role || solo.bio}</span>}
                        {solo.spotify && <span className="mt-1 flex items-center gap-1.5 text-[12.5px] font-semibold text-gray-700 dark:text-zinc-300"><SpotifyLogo size={14} /> {t('Listen on Spotify')}</span>}
                    </span>
                    <ChevronRight size={18} className="shrink-0 text-gray-400" />
                </button>
            ) : (
                <div className="-mx-1 flex gap-4 overflow-x-auto px-1 pb-1 pt-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                    {artists.map((a, i) => {
                        const ig = instagramUrl(a);
                        const more = hasMore(a);
                        const Tag = more ? 'button' : ig ? 'a' : 'div';
                        const props = more ? { type: 'button', onClick: () => show(a) } : ig ? { href: ig, target: '_blank', rel: 'noopener noreferrer' } : {};
                        return (
                            <Tag key={`${a.name}-${i}`} {...props} className="flex w-24 shrink-0 flex-col items-center gap-2 text-center">
                                <span className="relative">
                                    <Photo artist={a} className="h-20 w-20 text-[24px]" />
                                    {a.spotify && <span className="absolute -bottom-0.5 -right-0.5 flex h-7 w-7 items-center justify-center rounded-full bg-white text-black ring-1 ring-black/10 dark:bg-zinc-900 dark:text-white dark:ring-white/15"><SpotifyLogo size={17} /></span>}
                                </span>
                                {/* Full names on up to two lines; the role under it, also up to two lines (no cut-off at both ends). */}
                                <span className="w-full">
                                    <span className="line-clamp-2 break-words text-[13px] font-bold leading-tight">{a.name}</span>
                                    {(a.role || ig) && (
                                        <span className="mt-0.5 line-clamp-2 break-words text-[11.5px] leading-snug text-gray-600 dark:text-zinc-400">
                                            {ig && !a.role && <Instagram size={11} className="mr-0.5 inline-block align-[-1px]" />}{a.role || `@${a.instagram}`}
                                        </span>
                                    )}
                                </span>
                            </Tag>
                        );
                    })}
                </div>
            ))}
            <ArtistSheet artist={shown} open={open} onClose={() => setOpen(false)} />
        </div>
    );
};

export default ArtistLineup;

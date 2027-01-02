import React, { useMemo } from 'react';
import { useParams } from 'react-router-dom';
import Instagram from '../../icons/instagram';
import { Button, Section } from '../../components/app';
import ArtistLineup from '../../components/app/ArtistLineup';
import SpotifyLogo from '../../components/app/SpotifyLogo';
import useDynamicMeta from '../../hooks/useDynamicMeta';
import { useStableLocation } from '../../hooks/useStableLocation';
import { useT } from '../../i18n';
import { spotifyArtistId } from '../../lib/artists';
import { onePerTrip } from '../../lib/ticketing';
import { APP_ORIGIN, appPath } from '../host';
import { shareLink } from '../community/communityParts';
import { fromListing, fromShow } from '../explore/exploreItems';
import { PosterGrid } from '../explore/Listing';
import { ActionBar, BackButton, ExpandedMissing, ExpandedPage, ExpandedSkeleton, useCloseExpanded } from '../pages/ExpandedCard';
import { useShowListings } from '../shows/useShowListings';
import { isListed, useTicketedEvents } from '../tickets/useTicketedEvents';
import ArtistFace from './ArtistFace';
import { playsIn, useArtists } from './useArtists';

/*
 * /artists/:key: one artist. Their face and name, what they sound like in a few
 * lines, Spotify's own player with their top songs (the same one as on a show's
 * line-up, with the same cookie rules), their Instagram, and the shows they're on
 * that are listed here. Nothing is said about an artist that isn't on the page:
 * no follower counts, no rankings.
 */

const ArtistPage = ({ overlay = false }) => {
    const t = useT();
    const { key } = useParams();
    const location = useStableLocation();
    const { artists, loaded } = useArtists();
    const artist = artists.find(a => a.key === key) || null;
    const close = useCloseExpanded(appPath('/artists'));
    useDynamicMeta({ page: 'artist', ...(artist ? { title: artist.name, description: artist.bio || undefined } : {}) });

    const { shows } = useShowListings();
    const { events } = useTicketedEvents();
    const from = overlay ? undefined : location;
    const playing = useMemo(() => (artist ? playsIn(artist, [
        ...onePerTrip(events.filter(isListed)).map(e => fromShow(e, from)),
        ...shows.map(l => fromListing(l, from)),
    ]).sort((a, b) => (a.when?.getTime() || 0) - (b.when?.getTime() || 0)) : []), [artist, events, shows, from]);

    const frame = { overlay, onClose: close, back: <BackButton to={appPath('/artists')}>{t('Artists')}</BackButton>, label: artist?.name || t('Artist') };
    if (!artist) {
        return (
            <ExpandedPage {...frame} body={loaded
                ? <ExpandedMissing title={t('This artist isn’t listed')} message={t('The link may be old, or the name spelt another way.')} action={<Button to={appPath('/artists')}>{t('See all artists')}</Button>} />
                : <ExpandedSkeleton />} />
        );
    }

    const ig = artist.instagram ? `https://instagram.com/${artist.instagram}` : null;
    const bar = (
        <ActionBar onShare={() => shareLink({ title: artist.name, url: `${APP_ORIGIN}/artists/${encodeURIComponent(artist.key)}` })}>
            {artist.spotify && <Button size="lg" icon={SpotifyLogo} href={artist.spotify} target="_blank" rel="noopener noreferrer" className="flex-1">Spotify</Button>}
            {ig && <Button size="lg" variant={artist.spotify ? 'secondary' : 'primary'} icon={Instagram} href={ig} target="_blank" rel="noopener noreferrer" className="flex-1">Instagram</Button>}
        </ActionBar>
    );

    return (
        <ExpandedPage
            {...frame}
            hero={<div className="flex justify-center px-5 pb-5 pt-14 sm:pt-12"><ArtistFace artist={artist} eager px={480} className="h-36 w-36 text-[52px] sm:h-44 sm:w-44" /></div>}
            bar={artist.spotify || ig ? bar : undefined}
        >
            <div className="space-y-1.5 text-center">
                <h1 className="font-heading text-[28px] font-extrabold leading-[1.1] tracking-[-0.03em] sm:text-[34px]">{artist.name}</h1>
                {artist.type && <p className="text-[15px] text-gray-600 dark:text-zinc-400">{t(artist.type)}</p>}
                {ig && <p><a href={ig} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-[32px] items-center gap-1.5 text-[14px] font-semibold text-gray-700 dark:text-zinc-300"><Instagram size={14} /> @{artist.instagram}</a></p>}
            </div>

            {artist.bio && <p className="whitespace-pre-line text-[16px] leading-relaxed text-gray-700 dark:text-zinc-300">{artist.bio}</p>}

            {spotifyArtistId(artist.spotify) && (
                <Section title={t('Top songs')}>
                    {/* Only the player: the name, the words and the links are already on this page. */}
                    <ArtistLineup key={artist.key} lineup={[{ name: artist.name, spotify: artist.spotify, image: artist.image }]} />
                </Section>
            )}

            {playing.length > 0 && (
                <Section title={playing.length === 1 ? t('Playing soon') : t('Shows coming up')}>
                    <PosterGrid items={playing.slice(0, 8)} withCity />
                </Section>
            )}
        </ExpandedPage>
    );
};

export default ArtistPage;

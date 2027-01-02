import React, { useState } from 'react';
import { artistPhoto } from '../../lib/artists';
import { sizedImage } from '../../lib/image';
import { cn } from '../../lib/utils';

/*
 * An artist's face: the photo the team uploaded, else the one on their Spotify
 * page (passed through our server, never stored), else their initial.
 */
const ArtistFace = ({ artist, className, px = 320, eager = false }) => {
    const src = artistPhoto(artist);
    const [failed, setFailed] = useState('');
    return (
        <span className={cn('flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-gradient-to-br from-emerald-400/30 to-sky-400/30 font-heading font-black text-gray-700 ring-1 ring-black/[0.06] dark:text-zinc-200 dark:ring-white/[0.1]', className)}>
            {src && failed !== src
                ? <img src={sizedImage(src, px)} alt="" loading={eager ? 'eager' : 'lazy'} decoding="async" className="h-full w-full object-cover" onError={() => setFailed(src)} />
                : (artist.name || '?').trim().slice(0, 1).toUpperCase()}
        </span>
    );
};

export default ArtistFace;

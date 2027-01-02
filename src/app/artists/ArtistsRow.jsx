import React, { useMemo } from 'react';
import { useT } from '../../i18n';
import { appPath } from '../host';
import ArtistStrip from './ArtistStrip';
import { useArtists } from './useArtists';

/*
 * Explore's way in to the Artists page: one row of faces that swipes, with "See
 * all". A different dozen of the big names each day, so it isn't always the A's.
 * Nothing shows until there are artists to show.
 */
const SHOWN = 12;

const ArtistsRow = ({ from }) => {
    const t = useT();
    const { artists } = useArtists();
    const faces = useMemo(() => {
        const big = artists.filter(a => a.size === 'big');
        const pool = big.length >= 6 ? big : artists;
        if (pool.length <= SHOWN) return pool;
        const start = (Math.floor(Date.now() / 86400000) * 7) % pool.length;
        return [...pool.slice(start), ...pool.slice(0, start)].slice(0, SHOWN);
    }, [artists]);
    if (faces.length < 4) return null;
    return <ArtistStrip title={t('Artists')} artists={faces} from={from} allTo={appPath('/artists')} />;
};

export default ArtistsRow;

import React from 'react';
import { Link } from 'react-router-dom';
import ChevronRight from '../../icons/chevron-right';
import { useT } from '../../i18n';
import { appPath } from '../host';
import ArtistFace from './ArtistFace';

/*
 * A row of artists' faces that swipes: each opens the artist's page. Used by
 * Explore's way in to the Artists page (ArtistsRow) and by its search, where an
 * artist can be the answer.
 *
 *   whyByKey  a few words under a name (Ask Newbi's reason), by artist key
 *   allTo     where "See all" goes; left out, there is no "See all"
 */
const ArtistStrip = ({ title, artists, whyByKey, from, allTo }) => {
    const t = useT();
    if (!artists?.length) return null;
    return (
        <section className="space-y-4">
            <div className="flex items-center justify-between gap-3">
                <h2 className="min-w-0 truncate font-heading text-[22px] font-extrabold tracking-[-0.03em] lg:text-[28px]">{title}</h2>
                {allTo && (
                    <Link to={allTo} className="-mr-2 flex h-10 shrink-0 items-center gap-0.5 rounded-full px-2 text-[14px] font-semibold text-gray-600 dark:text-zinc-400">
                        {t('See all')} <ChevronRight size={15} />
                    </Link>
                )}
            </div>
            <div className="-mx-4 flex snap-x scroll-px-4 gap-4 overflow-x-auto overscroll-x-contain px-4 [scrollbar-width:none] sm:-mx-6 sm:scroll-px-6 sm:px-6 lg:-mx-8 lg:scroll-px-8 lg:gap-6 lg:px-8 [&::-webkit-scrollbar]:hidden">
                {artists.map(a => (
                    <Link
                        key={a.key}
                        to={appPath(`/artists/${encodeURIComponent(a.key)}`)}
                        state={from ? { backgroundLocation: from } : undefined}
                        style={{ WebkitTapHighlightColor: 'transparent' }}
                        className="flex w-[88px] shrink-0 snap-start flex-col items-center text-center transition-transform duration-200 active:scale-[0.97] lg:w-[112px]"
                    >
                        <ArtistFace artist={a} px={320} className="aspect-square w-full text-[26px]" />
                        <span className="mt-2 line-clamp-2 w-full break-words text-[13px] font-bold leading-tight">{a.name}</span>
                        {(whyByKey?.[a.key] || (whyByKey && a.type)) && <span className="mt-0.5 line-clamp-2 w-full break-words text-[11.5px] leading-snug text-gray-600 dark:text-zinc-400">{whyByKey[a.key] || t(a.type)}</span>}
                    </Link>
                ))}
            </div>
        </section>
    );
};

export default ArtistStrip;

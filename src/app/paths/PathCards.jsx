import React, { useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import X from '../../icons/x';
import { SectionHeader, GLASS } from '../pages/parts';
import { appPath } from '../host';
import { cn } from '../../lib/utils';
import { useT } from '../../i18n';
import reel from '../../assets/landing/reel-3d.webp';
import college from '../../assets/landing/campus-3d.webp';
import { PATHS, closePath, creatorCardOpen, flyToTab, pickPath, startPathsClock, usePaths } from './paths';

/*
 * Creator and Campus on Home, for people who are neither: two small cards under the
 * shows, side by side. Tapping one puts its tab in the bar and opens it; the cross is
 * "Not me" and the card is gone for good on this phone (the rows on You stay). The creator
 * card is there for someone's first three days, then only its row on You is left.
 *
 *   isCreator, isStudent  already one: no card for it
 *   campus                whether Campus can be seen at all (launch.js)
 */
// Each picture stands on its card's top edge, in the space the card leaves above itself.
const ART = { creator: { src: reel, cls: 'right-3 h-[74px] sm:h-[88px]' }, campus: { src: college, cls: 'right-1 h-[66px] sm:h-[80px]' } };

const PathCard = ({ path }) => {
    const t = useT();
    const navigate = useNavigate();
    const ref = useRef(null);
    const art = ART[path.id];
    const open = () => {
        pickPath(path.id);
        flyToTab(ref.current, path.id);
        // The tab lands first, then its page opens.
        setTimeout(() => navigate(appPath(path.to)), 560);
    };
    return (
        <div className="relative pt-12">
            <div className={cn('rounded-[1.5rem] px-4 pb-4 pt-10', GLASS)}>
                <p className="font-heading text-[17px] font-extrabold leading-tight tracking-[-0.02em]">{t(path.label)}</p>
                <p className="mt-1 text-[13px] leading-snug text-gray-600 dark:text-zinc-400">{t(path.text)}</p>
                <p className="mt-2.5 text-[13px] font-bold text-emerald-700 dark:text-neon-green">{t('Add {tab}', { tab: t(path.tab) })}</p>
            </div>
            <img ref={ref} src={art.src} alt="" className={cn('pointer-events-none absolute top-0 w-auto select-none drop-shadow-[0_10px_14px_rgba(0,0,0,0.35)]', art.cls)} />
            {/* The whole card is the button; the cross sits above it. */}
            <button type="button" onClick={open} aria-label={t(path.label)} className="absolute inset-x-0 bottom-0 top-12 rounded-[1.5rem] transition-transform active:scale-[0.98]" style={{ WebkitTapHighlightColor: 'transparent' }} />
            <button type="button" onClick={() => closePath(path.id)} aria-label={t('Not me')} className="absolute left-0 top-12 flex h-11 w-11 items-center justify-center rounded-full text-gray-500 hover:text-gray-900 dark:text-zinc-500 dark:hover:text-white"><X size={15} /></button>
        </div>
    );
};

const PathCards = ({ isCreator, isStudent, campus = true }) => {
    const t = useT();
    const { picked, closed, since } = usePaths();
    useEffect(() => { startPathsClock(); }, []);
    const show = [
        // For the first three days only; after that it is the row on You.
        !isCreator && !picked.creator && !closed.creator && creatorCardOpen(since) && PATHS.creator,
        campus && !isStudent && !picked.campus && !closed.campus && PATHS.campus,
    ].filter(Boolean);
    if (!show.length) return null;
    return (
        <section>
            <SectionHeader title={t('More than shows')} />
            <div className="grid grid-cols-2 gap-3 lg:max-w-2xl">
                {show.map(path => <PathCard key={path.id} path={path} />)}
            </div>
        </section>
    );
};

export default PathCards;

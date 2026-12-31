import React from 'react';
import { Link } from 'react-router-dom';
import SmoothImage from '../../components/app/SmoothImage';
import { brandThumb } from '../../lib/brandThumbs';
import { sizedImage } from '../../lib/image';
import { useT } from '../../i18n';
import { appPath } from '../host';
import { niceDay, rupees } from './parts';

/* A show with a student price, the price stuck on its poster. */
export const PriceCard = ({ p }) => {
    const t = useT();
    return (
        <Link to={appPath(`/shows/${p.id}`)} className="group block min-w-0">
            <span className="relative block aspect-video overflow-hidden rounded-2xl bg-[#0b0d12]">
                <SmoothImage whole src={sizedImage(p.image || brandThumb(p.title), 480)} placeholder={p.image ? sizedImage(p.image, 160) : undefined} alt="" className="h-full w-full object-cover" />
                <span className="absolute bottom-2.5 left-2.5 -rotate-3 rounded-lg border-2 border-black bg-neon-green px-2 py-0.5 font-heading text-[17px] font-black text-black shadow-[2px_2px_0_#000]">{rupees(p.price)}</span>
            </span>
            <span className="mt-2.5 block truncate text-[15px] font-bold">{p.title}</span>
            <span className="block truncate text-[13px] text-gray-600 dark:text-zinc-400">{[niceDay(p.date, { weekday: 'short', day: 'numeric', month: 'short' }), p.city].filter(Boolean).join(' · ')}</span>
            {(p.mine || p.left === 0 || p.was) && <span className="block truncate text-[13px] font-semibold text-gray-600 dark:text-zinc-400">{p.mine ? t('You have the code') : p.left === 0 ? t('All taken') : t('Usually {price}', { price: rupees(p.was) })}</span>}
        </Link>
    );
};

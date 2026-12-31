import React from 'react';
import art from '../../assets/campus/campus.webp';
import { cn } from '../../lib/utils';
import BrandLayers, { BRAND_GLASS } from '../../components/app/BrandLayers';
import { INPUT, ERROR_RING } from '../../components/app/controls';
import SuggestInput from '../../components/ui/SuggestInput';

/*
 * A Newbi panel with the campus standing on its corner, its tower breaking out of
 * the top. The panel clips its own glow, so the picture is laid over it, not in it.
 * artClass places and sizes the picture; the content keeps clear of it.
 */
export const CampusPanel = ({ children, className, artClass, as: Tag = 'section' }) => (
    <Tag className={cn('relative', className)}>
        <div className={cn('rounded-[2rem] p-5 sm:p-7', BRAND_GLASS)}>
            <BrandLayers mark={null} />
            <div className="relative">{children}</div>
        </div>
        <img src={art} alt="" width={720} height={602} className={cn('pointer-events-none absolute select-none drop-shadow-[0_14px_18px_rgba(0,0,0,0.28)]', artClass)} />
    </Tag>
);

/* A labelled field with suggestions, matching TextInput. */
export const SuggestField = ({ label, error, hint, id, ...props }) => (
    <label htmlFor={id} className="block space-y-1.5">
        <span className="block px-1 text-[13px] font-bold text-gray-700 dark:text-zinc-300">{label}</span>
        <SuggestInput id={id} className={cn(INPUT, 'h-[52px] px-4', error && ERROR_RING)} {...props} />
        {error ? <span role="alert" className="block px-1 text-[13px] font-medium text-red-600 dark:text-red-400">{error}</span>
            : hint && <span className="block px-1 text-[12px] text-gray-600 dark:text-zinc-400">{hint}</span>}
    </label>
);

export const niceDay = (d, opts = { day: 'numeric', month: 'short' }) => new Date(`${d}T00:00:00`).toLocaleDateString('en-IN', opts);
export const rupees = (n) => `₹${Number(n).toLocaleString('en-IN')}`;

/* A photo made small enough to send, turned the right way up. Resolves to a JPEG data URL. */
export const shrinkPhoto = async (file, max = 1600) => {
    const picture = await createImageBitmap(file, { imageOrientation: 'from-image' });
    const scale = Math.min(1, max / Math.max(picture.width, picture.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(picture.width * scale);
    canvas.height = Math.round(picture.height * scale);
    canvas.getContext('2d').drawImage(picture, 0, 0, canvas.width, canvas.height);
    picture.close?.();
    return canvas.toDataURL('image/jpeg', 0.85);
};

import React, { useState } from 'react';
import art from '../../assets/campus/campus.webp';
import { cn } from '../../lib/utils';
import { useT } from '../../i18n';
import BrandLayers, { BRAND_GLASS } from '../../components/app/BrandLayers';
import { INPUT, ERROR_RING } from '../../components/app/controls';
import SuggestInput from '../../components/ui/SuggestInput';
import { sizedImage } from '../../lib/image';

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

/*
 * Brands send every kind of logo. A square one (an app icon) fills its space edge to edge;
 * a wide wordmark, or a tall one, is shown whole on white with room around it.
 */
const Logo = ({ src, name = '', pad }) => {
    const [square, setSquare] = useState(false);
    return (
        <img
            src={sizedImage(src, 320)}
            alt={name}
            onLoad={(e) => { const { naturalWidth: w, naturalHeight: h } = e.currentTarget; setSquare(Boolean(w && h) && w / h > 0.88 && w / h < 1.14); }}
            className={cn('h-full w-full', square ? 'object-cover' : cn('object-contain', pad))}
        />
    );
};

/* A brand's logo as a tile, for cards and sheets. */
export const BrandLogo = ({ src, name, className }) => (
    <span className={cn('inline-flex shrink-0 items-center justify-center overflow-hidden rounded-2xl bg-white ring-1 ring-black/10', className)}>
        <Logo src={src} name={name} pad="p-[12%]" />
    </span>
);

/* A scalloped edge, as on a sewn patch: `n` bumps round a 100-wide box. */
const scallop = (r, n = 14, bump = 4.5) => {
    const at = (a, d) => `${(50 + Math.cos(a) * d).toFixed(2)} ${(50 + Math.sin(a) * d).toFixed(2)}`;
    const step = (Math.PI * 2) / n;
    return `M${at(0, r - bump)}${Array.from({ length: n }, (_, i) => `Q${at((i + 0.5) * step, r + bump)} ${at((i + 1) * step, r - bump)}`).join('')}Z`;
};
const EDGE = scallop(45);

/*
 * The patch an ambassador wears for a brand: a neon seal cut out like a sticker, the
 * brand's logo filling the middle. Give it a size with className (h-9 w-9 and up).
 */
export const BrandPatch = ({ src, label, className }) => (
    <span title={label} className={cn('relative inline-block shrink-0 drop-shadow-[2px_2px_0_rgba(0,0,0,0.9)] dark:drop-shadow-[2px_2px_0_rgba(255,255,255,0.35)]', className)}>
        <svg viewBox="0 0 100 100" aria-hidden="true" className="absolute inset-0 h-full w-full overflow-visible">
            <path d={EDGE} fill="#fff" stroke="#fff" strokeWidth="11" strokeLinejoin="round" />
            <path d={EDGE} fill="#39FF14" stroke="#000" strokeWidth="5" strokeLinejoin="round" />
        </svg>
        <span className="absolute inset-[17%] overflow-hidden rounded-full bg-white shadow-[0_0_0_max(1.5px,0.06em)_#000]"><Logo src={src} name={label} pad="p-[8%]" /></span>
    </span>
);

/*
 * The small version, for beside a name: the logo itself as a sticker, as wide as the logo
 * is, so a wordmark stays readable at the size of a line of text.
 */
/* tucked: behind another in a pile, so it takes that one's size and only its edge shows. */
const BrandSticker = ({ src, label, className, tucked }) => {
    const [wide, setWide] = useState(false);
    return (
        <span title={label} className={cn('inline-flex h-[1.02em] items-center overflow-hidden rounded-[0.26em] border-[2.5px] border-black bg-white align-[-0.16em] shadow-[2px_2px_0_#000,0_0_0_1.5px_#fff] dark:shadow-[0_0_0_2px_#fff,3px_3px_0_1px_#39FF14]', tucked && 'h-full w-full', className)}>
            <img src={sizedImage(src, 320)} alt={label} onLoad={(e) => { const { naturalWidth: w, naturalHeight: h } = e.currentTarget; setWide(Boolean(h) && w / h >= 1.14); }} className={tucked ? 'h-full w-full object-cover' : cn('h-full w-auto max-w-[3em] object-contain', wide ? 'px-[0.2em] py-[0.1em]' : 'min-w-[0.85em]')} />
        </span>
    );
};

/*
 * One brand: its sticker. More than one: a single pile on the same line, the others peeking
 * out from behind; a tap brings the next one to the front.
 */
export const BrandStickers = ({ brands, label }) => {
    const t = useT();
    const on = brands.filter(b => !b.over).slice(0, 4);
    const [first, setFirst] = useState(0);
    if (!on.length) return null;
    if (on.length === 1) return <BrandSticker src={on[0].logo} label={label(on[0])} className="ml-2 rotate-3" />;
    return (
        <button
            type="button"
            onClick={() => setFirst(n => (n + 1) % on.length)}
            aria-label={t('{brands}. Show the next one', { brands: on.map(label).join(', ') })}
            style={{ marginRight: `${0.34 * (on.length - 1)}em`, WebkitTapHighlightColor: 'transparent' }}
            className="relative ml-2 inline-flex align-[-0.16em] tracking-[inherit]"
        >
            {on.map((b, i) => {
                const depth = (i - first + on.length) % on.length;
                return (
                    <span key={b.id} className={cn('flex transition-transform duration-300 ease-[cubic-bezier(0.3,1.4,0.5,1)] motion-reduce:transition-none', depth ? 'absolute inset-0' : 'relative')} style={{ zIndex: on.length - depth, transform: `translate(${depth * 0.34}em, ${depth * -0.1}em) rotate(${depth ? 4 + depth * 6 : -3}deg)` }}>
                        <BrandSticker src={b.logo} label={label(b)} tucked={depth > 0} />
                    </span>
                );
            })}
        </button>
    );
};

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

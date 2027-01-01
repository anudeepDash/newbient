import React, { useLayoutEffect, useRef, useState } from 'react';
import { cn } from '../../lib/utils';
import { storageCopy } from '../../lib/image';
import { brandThumb } from '../../lib/brandThumbs';

/*
 * A picture that never pops in. `placeholder` (a small copy that is already
 * downloaded or quick to fetch, such as a Firebase upload's 160px copy, which
 * the poster glow loads anyway) shows at once, stretched (the browser smooths
 * it into a soft blur); `src` fades in over it once it has loaded and decoded.
 * Without a placeholder the picture just fades in.
 *
 *   <SmoothImage src={sizedImage(poster, 960)} placeholder={sizedImage(poster, 160)} className="h-full w-full object-cover" />
 *
 * whole: for a wide box that may get a poster of another shape. A tall, square or wide
 * one (BookMyShow's are 2:1) is hung whole, like a framed print with rounded corners and a shadow, on a
 * soft wash of its own colours, instead of losing its edges or its headline. One close
 * to the box's shape fills it as usual. A box that fades its bottom edge should stop
 * doing so for a framed one (UNFADE_FRAMED on the box) and pass `fade`, so only the wash fades.
 *
 * If a picture fails, it's asked for again straight from storage, and after that the
 * Newbi artwork stands in, so there's never a broken-image mark.
 *
 * className styles both layers (a transition class in it replaces the fade's own); put it in a `relative` box (the placeholder
 * is absolutely positioned behind the picture).
 */
export const UNFADE_FRAMED = '[&:has(img[data-framed])]:![-webkit-mask-image:none] [&:has(img[data-framed])]:![mask-image:none]';

const shapeOf = (img) => {
    const ratio = img.naturalWidth > 0 ? img.naturalWidth / img.naturalHeight : 0;
    return !ratio ? null : ratio < 1.4 ? 'tall' : ratio > 1.85 ? 'wide' : null;
};

// The shadow fits in the gap under the poster; a longer one is cut off in a straight line.
const FRAME = '!absolute left-1/2 top-1/2 !-translate-x-1/2 !-translate-y-1/2 rounded-[0.7rem] !object-contain shadow-[0_4px_12px_-4px_rgba(0,0,0,0.5)] ring-1 ring-white/20';
/* The wash is scaled up past its box, which cuts it at 87%: it must be gone by then or it leaves a line.
 * How a framed poster's wash ends: down into a card's body (`fade`), or for the lead, to the right on big screens. */
const FADES = {
    true: ' [mask-image:linear-gradient(to_bottom,#000_50%,transparent_85%)]',
    lead: ' max-lg:[mask-image:linear-gradient(to_bottom,#000_50%,transparent_85%)] lg:[mask-image:linear-gradient(to_right,#000_40%,rgba(0,0,0,0.6)_58%,rgba(0,0,0,0.2)_72%,transparent_82%)]',
};

const FRAMED = { tall: `${FRAME} !h-[88%] !w-auto max-w-[92%]`, wide: `${FRAME} !h-auto !w-[92%] max-h-[88%]` };

const SmoothImage = ({ src, placeholder, alt = '', className, onLoad, whole = false, fade = false, ...rest }) => {
    const ref = useRef(null);
    const [loaded, setLoaded] = useState(false);
    const [shape, setShape] = useState(null);
    // What to show instead, once `src` itself has failed: { of: src, url }.
    const [instead, setInstead] = useState(null);
    const shown = instead?.of === src ? instead.url : src;

    // Already in the cache: show it straight away, with no fade.
    useLayoutEffect(() => {
        const img = ref.current;
        const ready = Boolean(img?.complete && img.naturalWidth);
        setLoaded(ready);
        setShape(ready ? shapeOf(img) : null);
    }, [src]);

    const failed = () => {
        const direct = storageCopy(shown);
        const art = brandThumb(alt || src);
        if (direct) setInstead({ of: src, url: direct });
        else if (shown !== art) setInstead({ of: src, url: art });
        else setLoaded(true);
    };

    const framed = whole ? FRAMED[shape] : null;
    const showPlaceholder = framed || (placeholder && placeholder !== src);

    return (
        <>
            {showPlaceholder && (
                <img
                    src={placeholder || src}
                    alt=""
                    aria-hidden="true"
                    decoding="async"
                    loading={rest.loading}
                    draggable={false}
                    onLoad={(e) => { if (whole) setShape(shapeOf(e.currentTarget)); }}
                    onError={(e) => { e.currentTarget.style.display = 'none'; }}
                    className={cn(className, '!absolute inset-0 transition-opacity duration-300', framed ? '!h-full !w-full !scale-[1.35] !object-cover blur-xl brightness-[0.8] saturate-[1.35]' + (FADES[fade] || '') : loaded && 'opacity-0 delay-300')}
                />
            )}
            <img
                ref={ref}
                src={shown}
                alt={alt}
                decoding="async"
                draggable={false}
                data-framed={framed ? '' : undefined}
                onLoad={(e) => { setLoaded(true); if (whole) setShape(shapeOf(e.currentTarget)); onLoad?.(e); }}
                onError={failed}
                className={cn('transition-opacity duration-300 ease-out', whole && 'relative', className, framed, loaded ? 'opacity-100' : 'opacity-0')}
                {...rest}
            />
        </>
    );
};

export default SmoothImage;

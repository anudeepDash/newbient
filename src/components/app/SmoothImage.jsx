import React, { useLayoutEffect, useRef, useState } from 'react';
import { cn } from '../../lib/utils';

/*
 * A picture that never pops in. `placeholder` (a small copy that is already
 * downloaded or quick to fetch, such as a Firebase upload's 160px copy, which
 * the poster glow loads anyway) shows at once, stretched (the browser smooths
 * it into a soft blur); `src` fades in over it once it has loaded and decoded.
 * Without a placeholder the picture just fades in.
 *
 *   <SmoothImage src={sizedImage(poster, 960)} placeholder={sizedImage(poster, 160)} className="h-full w-full object-cover" />
 *
 * whole: for a wide box that may get a tall or square poster. Such a picture shows whole, over a soft blur of itself,
 * rather than losing its top and bottom; a wide one fills the box as usual.
 *
 * className styles both layers (a transition class in it replaces the fade's own); put it in a `relative` box (the placeholder
 * is absolutely positioned behind the picture).
 */
const isTall = (img) => img.naturalWidth > 0 && img.naturalWidth / img.naturalHeight < 1.4;

const SmoothImage = ({ src, placeholder, alt = '', className, onLoad, whole = false, ...rest }) => {
    const ref = useRef(null);
    const [loaded, setLoaded] = useState(false);
    const [tall, setTall] = useState(false);

    // Already in the cache: show it straight away, with no fade.
    useLayoutEffect(() => {
        const img = ref.current;
        const ready = Boolean(img?.complete && img.naturalWidth);
        setLoaded(ready);
        setTall(ready && isTall(img));
    }, [src]);

    const fit = whole && tall;
    const showPlaceholder = fit || (placeholder && placeholder !== src);

    return (
        <>
            {showPlaceholder && (
                <img
                    src={placeholder || src}
                    alt=""
                    aria-hidden="true"
                    decoding="async"
                    draggable={false}
                    onLoad={(e) => { if (whole) setTall(isTall(e.currentTarget)); }}
                    className={cn(className, '!absolute inset-0 transition-opacity duration-300', fit ? '!scale-125 object-cover blur-lg brightness-[0.6]' : loaded && 'opacity-0 delay-300')}
                />
            )}
            <img
                ref={ref}
                src={src}
                alt={alt}
                decoding="async"
                draggable={false}
                onLoad={(e) => { setLoaded(true); if (whole) setTall(isTall(e.currentTarget)); onLoad?.(e); }}
                onError={() => setLoaded(true)}
                className={cn('transition-opacity duration-300 ease-out', whole && 'relative', className, fit && 'object-contain', loaded ? 'opacity-100' : 'opacity-0')}
                {...rest}
            />
        </>
    );
};

export default SmoothImage;

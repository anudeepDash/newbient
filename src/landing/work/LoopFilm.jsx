import { useEffect, useRef, useState } from 'react';
import Play from 'lucide-react/dist/esm/icons/play';
import Pause from 'lucide-react/dist/esm/icons/pause';
import { useT } from '../../i18n';

/*
 * A short silent film on repeat. It loads and plays only while it is on screen,
 * shows its still picture until then, and can be paused. People who prefer less
 * motion (or have data saver on) get the still and a play button.
 */
export default function LoopFilm({ film, className = '', frameClass = 'overflow-hidden bg-zinc-900', videoClass = '', eager = false }) {
    const t = useT();
    const ref = useRef(null);
    const stopped = useRef(false); // paused by the visitor, so scrolling back doesn't restart it
    const [playing, setPlaying] = useState(false);

    useEffect(() => {
        const el = ref.current;
        if (!el || typeof IntersectionObserver === 'undefined') return undefined;
        if (window.matchMedia('(prefers-reduced-motion: reduce)').matches || navigator.connection?.saveData) stopped.current = true;
        const io = new IntersectionObserver(([entry]) => {
            if (!entry.isIntersecting) el.pause();
            else if (!stopped.current) el.play().catch(() => {});
        }, { threshold: 0.35 });
        io.observe(el);
        return () => io.disconnect();
    }, []);

    const toggle = () => {
        const el = ref.current;
        stopped.current = !el.paused;
        if (el.paused) el.play().catch(() => {}); else el.pause();
    };

    return (
        <div className={`relative ${frameClass} ${className}`}>
            <video
                ref={ref}
                src={film.src}
                poster={film.poster}
                width={film.width}
                height={film.height}
                aria-label={t(film.label)}
                muted
                loop
                playsInline
                preload={eager ? 'metadata' : 'none'}
                onPlay={() => setPlaying(true)}
                onPause={() => setPlaying(false)}
                className={`block h-full w-full object-cover object-top ${videoClass}`}
            />
            <button type="button" onClick={toggle} aria-label={playing ? t('Pause the film') : t('Play the film')} className="absolute bottom-1 right-1 flex h-11 w-11 items-center justify-center sm:bottom-2 sm:right-2">
                <span className="flex h-8 w-8 items-center justify-center rounded-full bg-black/70 text-white transition-colors hover:bg-black">
                    {playing ? <Pause size={14} fill="currentColor" aria-hidden="true" /> : <Play size={14} fill="currentColor" aria-hidden="true" />}
                </span>
            </button>
        </div>
    );
}

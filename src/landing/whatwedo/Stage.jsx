import { useEffect, useRef, useState } from 'react';
import s1 from '../../assets/landing/stage/1.webp';
import s2 from '../../assets/landing/stage/2.webp';
import s3 from '../../assets/landing/stage/3.webp';
import s4 from '../../assets/landing/stage/4.webp';
import s5 from '../../assets/landing/stage/5.webp';
import s6 from '../../assets/landing/stage/6.webp';
import s7 from '../../assets/landing/stage/7.webp';
import s8 from '../../assets/landing/stage/8.webp';
import encoreShot from '../../assets/landing/stage/encore.webp';

/*
 * The scene on newbi.live/what-we-do: one 3D town square in eight pictures. Every
 * picture has the same camera and everything the one before it had, plus what the
 * next service adds, so stacking them and fading the next one in looks like the
 * town being built. Before the first service it is in the dark, and after the
 * last one the lights go out for the encore.
 *
 * Pictures only: the same information is in the text beside it, so it is hidden
 * from screen readers. Motion lives in landing.css (nb-build-*).
 */
const SHOTS = [s1, s2, s3, s4, s5, s6, s7, s8];

export default function Stage({ step, encore }) {
    // The first picture comes with the page; the rest once it is up.
    const [ready, setReady] = useState(false);
    useEffect(() => { setReady(true); }, []);

    // The scene gives a little each time a service lands on it.
    const set = useRef(null);
    const last = useRef(step);
    useEffect(() => {
        const added = step > last.current;
        last.current = step;
        if (added && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
            set.current?.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.03)', offset: 0.3 }, { transform: 'scale(1)' }], { duration: 480, easing: 'ease-out' });
        }
    }, [step]);

    return (
        <div ref={set} className="nb-build-set relative h-full w-full select-none overflow-hidden" data-dark={step < 1 || undefined} aria-hidden="true">
            {SHOTS.map((src, i) => (i === 0 || ready) && (
                <img key={src} src={src} alt="" width="1280" height="1024" draggable="false" decoding="async" className="nb-build-shot" data-on={i === 0 || step > i || undefined} />
            ))}
            {ready && <img src={encoreShot} alt="" width="1280" height="1024" draggable="false" decoding="async" className="nb-build-shot nb-build-encore" data-on={encore || undefined} />}
        </div>
    );
}

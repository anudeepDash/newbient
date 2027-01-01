import React, { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { playFireworks } from './fireworks';
import { useT } from '../../i18n';

/*
 * One play of the celebration, over the whole screen. The page goes dark like a
 * night sky for the fireworks and the greeting, then comes back while the last
 * confetti falls. It never takes a tap: the page underneath keeps working, and
 * the first tap or key ends it. With reduced motion only the greeting shows.
 */
const GREETING_MS = 3500;
const EASE = 'cubic-bezier(0.22, 1, 0.36, 1)';

const NewYearShow = ({ year, from, onDone }) => {
    const t = useT();
    const rootRef = useRef(null);
    const canvasRef = useRef(null);
    const nightRef = useRef(null);
    const wordsRef = useRef(null);
    const doneRef = useRef(onDone);
    useEffect(() => { doneRef.current = onDone; }, [onDone]);

    useEffect(() => {
        const calm = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
        const finish = () => doneRef.current?.();
        const timers = [];
        let stop = () => {};

        nightRef.current?.animate?.([{ opacity: 0 }, { opacity: 1, offset: 0.1 }, { opacity: 1, offset: 0.82 }, { opacity: 0 }], { duration: GREETING_MS, fill: 'both' });
        wordsRef.current?.animate?.(calm
            ? [{ opacity: 0 }, { opacity: 1, offset: 0.1 }, { opacity: 1, offset: 0.82 }, { opacity: 0 }]
            : [
                { opacity: 0, transform: 'scale(0.6)', easing: EASE },
                { opacity: 1, transform: 'scale(1)', offset: 0.22 },
                { opacity: 1, transform: 'scale(1.03)', offset: 0.82 },
                { opacity: 0, transform: 'scale(1.08)' },
            ], { duration: GREETING_MS - (calm ? 0 : 250), delay: calm ? 0 : 250, fill: 'both' });

        if (calm) timers.push(setTimeout(finish, GREETING_MS));
        else stop = playFireworks(canvasRef.current, { from, onDone: finish });

        // A tap or key means they want the page: fade out quickly.
        let leaving = false;
        const leave = () => {
            if (leaving) return;
            leaving = true;
            rootRef.current?.animate?.([{ opacity: 1 }, { opacity: 0 }], { duration: 220, fill: 'forwards' });
            timers.push(setTimeout(finish, 220));
        };
        // Not the tap that started it.
        timers.push(setTimeout(() => {
            window.addEventListener('pointerdown', leave);
            window.addEventListener('keydown', leave);
        }, 350));
        return () => {
            stop();
            timers.forEach(clearTimeout);
            window.removeEventListener('pointerdown', leave);
            window.removeEventListener('keydown', leave);
        };
    }, [from]);

    return createPortal(
        <div ref={rootRef} data-takes-turn className="pointer-events-none fixed inset-0 z-[300] overflow-hidden">
            <div ref={nightRef} aria-hidden="true" className="absolute inset-0 opacity-0" style={{ background: 'radial-gradient(90% 60% at 50% 45%, rgba(5,6,8,0.88), rgba(5,6,8,0.7))' }} />
            <canvas ref={canvasRef} aria-hidden="true" className="absolute inset-0 h-full w-full" />
            <div className="absolute inset-0 flex items-center justify-center px-6">
                <p ref={wordsRef} role="status" className="text-center font-heading font-black text-white opacity-0">
                    <span className="block text-[30px] leading-tight tracking-tight sm:text-[44px]">{t('Happy New Year')}</span>
                    <span className="block text-[104px] leading-[0.95] tracking-tighter text-neon-green sm:text-[176px]">{year}</span>
                </p>
            </div>
        </div>,
        document.body
    );
};

export default NewYearShow;

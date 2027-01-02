import React, { useEffect, useLayoutEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useLocation } from 'react-router-dom';
import { isScrollLocked } from '../../hooks/useBodyScrollLock';
import { homeSpot } from '../../tour/find';
import { GO, LINK } from '../../tour/look';
import { Newbi, Sentence } from '../../tour/Newbi';
import { dropOffer, hush, markAsked, startTour, useTourOffer } from '../../tour/store';

/*
 * The N. hops off the Ask Newbi button and asks whether to show them something: the way
 * around, once the welcome film lifts (paths/Welcome.jsx), and a tab's own guide the first
 * time someone new opens it (useTabGuide.js). It only asks: nothing starts by itself and
 * nothing is covered or dimmed. "Not now", or going elsewhere, puts it back on its button,
 * and it doesn't ask about that again. The tours are all on You.
 */

const N = 56;
const LIFT = 84; // how far it hops up from its button

const Offer = ({ offer }) => {
    const [home, setHome] = useState(homeSpot);
    const [up, setUp] = useState(false);
    const [leaving, setLeaving] = useState(false);

    // Its button steps aside while the N. is out of it (tour.css).
    useLayoutEffect(() => {
        document.documentElement.classList.add('nb-touring');
        return () => document.documentElement.classList.remove('nb-touring');
    }, []);
    useEffect(() => {
        const timer = setTimeout(() => setUp(true), 120);
        // Asked, once it has been up long enough to be read: someone just passing through is asked next time.
        const read = setTimeout(() => markAsked(offer.tour), 2500);
        const onResize = () => setHome(homeSpot());
        window.addEventListener('resize', onResize);
        return () => { clearTimeout(timer); clearTimeout(read); window.removeEventListener('resize', onResize); };
    }, [offer.tour]);

    const no = () => { markAsked(offer.tour); if (offer.tour === 'around') hush('home'); setUp(false); setLeaving(true); setTimeout(dropOffer, 520); };
    useEffect(() => {
        const onKey = (e) => { if (e.key === 'Escape') no(); };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    const width = Math.min(window.innerWidth - 24, 340);
    const middle = home.x + home.size / 2;
    const left = Math.max(12, Math.min(middle - width + 52, window.innerWidth - width - 12));

    return createPortal(
        <div data-takes-turn className="pointer-events-none fixed inset-0 z-[70]">
            {up && (
                <div
                    role="dialog"
                    aria-label="Newbi offers a tour"
                    className="nb-tour-say pointer-events-auto absolute rounded-[1.6rem] border-2 border-black bg-[#0d0f14] px-5 pb-9 pt-5 text-white shadow-[0_0_0_2px_#fff,0_26px_60px_-18px_rgba(0,0,0,0.9)]"
                    style={{ left, width, bottom: window.innerHeight - (home.y + home.size / 2 - LIFT), transformOrigin: `${middle - left}px 100%` }}
                >
                    <h2 className="font-heading text-[23px] font-extrabold leading-[1.14] tracking-[-0.03em] [word-spacing:0.06em]"><Sentence text={offer.title} /></h2>
                    <p className="mt-1.5 text-[15.5px] leading-[1.45] text-zinc-300">{offer.body}</p>
                    <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2">
                        <button type="button" onClick={() => startTour(offer.tour)} className={GO}>Show me</button>
                        <button type="button" onClick={no} className={LINK}>Not now</button>
                    </div>
                </div>
            )}
            <div aria-hidden="true" className="nb-tour-hop absolute" style={{ left: middle - N / 2, top: home.y + home.size / 2 - N / 2, width: N, height: N, transform: `translate3d(0, ${up ? -LIFT : 0}px, 0)` }}>
                <div className={leaving && !home.button ? 'nb-tour-vanish h-full w-full' : 'h-full w-full'}><Newbi talking={up} /></div>
            </div>
        </div>,
        document.body
    );
};

/* Waits its moment (the film to lift, the page to settle, anything open to be closed), then asks; not on another page. */
const TourOffer = () => {
    const offer = useTourOffer();
    const { pathname } = useLocation();
    const [due, setDue] = useState(null);
    useEffect(() => {
        if (!offer) return undefined;
        let timer;
        const ask = () => { if (isScrollLocked()) timer = setTimeout(ask, 700); else setDue(offer); };
        timer = setTimeout(ask, offer.wait || 0);
        return () => clearTimeout(timer);
    }, [offer]);
    useEffect(() => { if (offer && pathname !== offer.path) dropOffer(); }, [pathname, offer]);
    return offer && due === offer ? <Offer offer={offer} /> : null;
};

export default TourOffer;

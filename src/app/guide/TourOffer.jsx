import React, { useEffect, useLayoutEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useLocation } from 'react-router-dom';
import { homeSpot } from '../../tour/find';
import { GO, LINK } from '../../tour/look';
import { Newbi, Sentence } from '../../tour/Newbi';
import { dropOffer, hushTourNote, startTour, useTourOffer } from '../../tour/store';
import { firstTours } from '../../tour/tours/app';
import { useWho } from './who';

/*
 * The handover from the welcome film (paths/Welcome.jsx). The film lifts, what they picked
 * drops into the tab bar, and the N. hops off the Ask Newbi button and asks whether to show
 * them that part. It only asks: nothing starts by itself, nothing is covered or dimmed, and
 * going anywhere else or "Not now" puts it back on its button for good (the tours stay on You
 * and in the footer).
 *
 *   shows only   the quick look around
 *   one part     that part
 *   both         which one first; the other is offered when that one ends (tours/app.js nextTour)
 */

const N = 56;
const LIFT = 84; // how far it hops up from its button
const LABEL = { join: 'Creator', campaigns: 'Creator', verify: 'Student', campustasks: 'Student' };

const linesFor = (offer) => {
    if (offer.creator && offer.campus) return { title: 'Creator *and* student.', body: 'Both tabs are in your bar now. Which one should I show you first?' };
    if (offer.creator) return { title: 'So, you’re a *creator.*', body: 'Your tab is in the bar. Want me to show you how it works?' };
    if (offer.campus) return { title: 'So, you’re a *student.*', body: 'Your Campus tab is in the bar. Want me to show you how it works?' };
    return { title: 'Hi, I’m *Newbi.*', body: 'Want a quick look around? It takes about a minute.' };
};

const Offer = ({ offer }) => {
    const who = useWho();
    const { pathname } = useLocation();
    const [from] = useState(pathname);
    const [home, setHome] = useState(homeSpot);
    const [up, setUp] = useState(false);
    const [leaving, setLeaving] = useState(false);

    // Its button steps aside while the N. is out of it (tour.css).
    useLayoutEffect(() => {
        document.documentElement.classList.add('nb-touring');
        return () => document.documentElement.classList.remove('nb-touring');
    }, []);
    useEffect(() => {
        const timer = setTimeout(() => setUp(true), 420);
        const onResize = () => setHome(homeSpot());
        window.addEventListener('resize', onResize);
        return () => { clearTimeout(timer); window.removeEventListener('resize', onResize); };
    }, []);
    // They've gone somewhere: that's an answer.
    useEffect(() => { if (pathname !== from) dropOffer(); }, [pathname, from]);

    const no = () => { setUp(false); setLeaving(true); hushTourNote(); setTimeout(dropOffer, 520); };
    useEffect(() => {
        const onKey = (e) => { if (e.key === 'Escape') no(); };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, []);

    const starts = firstTours({ creator: offer.creator && (who.creator || 'picked'), campus: offer.campus && (who.campus || 'picked') });
    const { title, body } = linesFor(offer);
    const width = Math.min(window.innerWidth - 24, 360);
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
                    <h2 className="font-heading text-[24px] font-extrabold leading-[1.14] tracking-[-0.03em] [word-spacing:0.06em]"><Sentence text={title} /></h2>
                    <p className="mt-1.5 text-[15.5px] leading-[1.45] text-zinc-300">{body}</p>
                    <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2">
                        {starts.length > 1
                            ? starts.map(id => <button key={id} type="button" onClick={() => startTour(id)} className={GO}>{LABEL[id]}</button>)
                            : <button type="button" onClick={() => startTour(starts[0] || 'basics')} className={GO}>Show me</button>}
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

/* Waits for the film to lift and the picked tabs to land, then asks. */
const TourOffer = () => {
    const offer = useTourOffer();
    const [due, setDue] = useState(false);
    useEffect(() => {
        if (!offer) { setDue(false); return undefined; }
        const timer = setTimeout(() => setDue(true), offer.wait);
        return () => clearTimeout(timer);
    }, [offer]);
    return offer && due ? <Offer offer={offer} /> : null;
};

export default TourOffer;

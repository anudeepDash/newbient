import React from 'react';
import { hushTourNote, startTour, useTourNote } from '../../tour/store';

/*
 * Home's pointer to the live tour, for someone who hasn't taken one: one quiet line, no
 * box (owner, 2027-01-01: no banners), and nothing starts by itself. It goes for good once
 * a tour has been finished or "Not now" is tapped; the tours stay on You and in the footer.
 */
const link = '-my-3 inline-block whitespace-nowrap py-3 font-semibold text-gray-900 underline decoration-black/25 underline-offset-4 dark:text-white dark:decoration-white/30';

const GuideNote = () => {
    const show = useTourNote();
    if (!show) return null;
    return (
        <p className="text-[14px] leading-5 text-gray-600 dark:text-zinc-400 lg:text-[15px]">
            New here? Take a one-minute tour of the app.{' '}
            <button type="button" onClick={() => startTour('basics')} className={link}>Show me</button>{' · '}
            <button type="button" onClick={hushTourNote} className={link}>Not now</button>
        </p>
    );
};

export default GuideNote;

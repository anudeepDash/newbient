import React, { useEffect } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import CirclePlay from '../icons/circle-play';
import CircleCheck from '../icons/circle-check';
import Headline from '../app/pages/Headline';
import { HAIR, Row } from '../app/creator/home/plain';
import { cn } from '../lib/utils';
import { startTour, useSeenTours } from './store';

/*
 * The tours as a short list. Picking one starts it on the real page (TourLayer.jsx). A tour
 * has its own address (/guide/creator), which starts it straight away, so the team can send
 * someone the one that answers a question.
 *
 *   list  [{ id, title, steps }], in order      tours  { id: tour }, all of them
 *   base  where the list is mounted ('/guide', '/app/guide', '/admin/guide')
 */
const TourList = ({ list, tours, base, before, title, word, children }) => {
    const { tour } = useParams();
    const navigate = useNavigate();
    const seen = useSeenTours();

    // A tour's own link: start it, and leave the list's address behind for Back.
    useEffect(() => {
        if (!tour) return;
        if (tours[tour]) startTour(tour);
        navigate(base, { replace: true });
    }, [tour, tours, navigate, base]);

    return (
        <>
            <Headline before={before} title={title} word={word} onWord={() => startTour(list[0].id)} wordLabel={`Start: ${list[0].title}`} />
            <div className={cn(list.length > 6 && 'lg:columns-2 lg:gap-16', 'max-lg:max-w-xl', HAIR)}>
                {list.map((t) => {
                    const done = seen.has(t.id);
                    return (
                        <div key={t.id} className="break-inside-avoid">
                            <Row icon={done ? CircleCheck : CirclePlay} iconClass={done ? 'text-emerald-600 dark:text-neon-green' : undefined} title={t.title} onClick={() => startTour(t.id)}>{done ? 'Watched' : null}</Row>
                        </div>
                    );
                })}
            </div>
            {children}
        </>
    );
};

export default TourList;

import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import CirclePlay from '../icons/circle-play';
import CircleCheck from '../icons/circle-check';
import Headline from '../app/pages/Headline';
import { HAIR, MUTED, Row, Words } from '../app/creator/home/plain';
import { cn } from '../lib/utils';
import { startTour, useSeenTours } from './store';

/*
 * The guide page: every live tour, grouped by who it's for. Picking one starts it on the
 * real page (TourLayer.jsx). A tour has its own address (/guide/creator/tasks), which
 * starts it straight away, so the team can send someone the tour that answers a question.
 *
 *   tracks  [{ id, label, line, tours: [id] }]      tours  { id: { title, where, steps, needs } }
 *   base    where the guide is mounted ('/guide', '/app/guide', '/admin/guide')
 */
const TourList = ({ tracks, tours, base, before, title, word, hasTab = () => true, children }) => {
    const params = useParams();
    const navigate = useNavigate();
    const seen = useSeenTours();
    const track = tracks.find(t => t.id === params.track) || tracks[0];
    const pathOf = useCallback((t, id) => [base, t, id].filter(Boolean).join('/'), [base]);

    // A tour's own link: start it, and leave the list's address behind for Back.
    useEffect(() => {
        if (!params.tour || !tours[params.tour]) return;
        startTour(params.tour);
        navigate(pathOf(track.id), { replace: true });
    }, [params.tour, tours, navigate, pathOf, track.id]);

    // A tour about a part that isn't on for this person (its button isn't on the page) isn't offered.
    const [, settle] = useState(0);
    useEffect(() => { const timer = setTimeout(() => settle(1), 600); return () => clearTimeout(timer); }, []);
    const list = track.tours.map(id => tours[id]).filter(t => !t.needs || (typeof document !== 'undefined' && document.querySelector(t.needs)));
    const done = list.filter(t => seen.has(t.id)).length;
    const upNext = list.find(t => !seen.has(t.id)) || list[0];

    return (
        <>
            <Headline before={before} title={title} word={word} to={pathOf(track.id, upNext.id)} wordLabel={`Start: ${upNext.title}`} />

            <div className="space-y-1">
                {tracks.length > 1 && <Words label="Who it's for" items={tracks.map(t => ({ id: t.id, label: t.label }))} value={track.id} onPick={id => navigate(pathOf(id), { replace: true })} />}
                <p className={cn('max-w-2xl text-[15px] leading-relaxed lg:text-[17px]', MUTED)}>
                    {track.line}{' '}
                    {done > 0 && <span className="whitespace-nowrap font-semibold text-gray-900 dark:text-white">{done} of {list.length} done.</span>}
                </p>
            </div>

            <div className={cn('lg:columns-2 lg:gap-16', HAIR)}>
                {list.map((t) => {
                    const finished = seen.has(t.id);
                    return (
                        <div key={t.id} className="break-inside-avoid">
                            <Row icon={finished ? CircleCheck : CirclePlay} iconClass={finished ? 'text-emerald-600 dark:text-neon-green' : undefined} title={t.title} onClick={() => startTour(t.id)}>
                                {t.steps.filter(s => !s.tab || hasTab(s.tab)).length} steps{t.where && ` · starts on ${t.where}`}{finished && ' · Done'}
                            </Row>
                        </div>
                    );
                })}
            </div>

            {children}
        </>
    );
};

export default TourList;

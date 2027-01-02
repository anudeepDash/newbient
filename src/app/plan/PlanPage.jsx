import React, { useMemo } from 'react';
import { useParams } from 'react-router-dom';
import { Button } from '../../components/app';
import useDynamicMeta from '../../hooks/useDynamicMeta';
import { useStableLocation } from '../../hooks/useStableLocation';
import { findStops, readPlanCode } from '../../lib/planLink';
import { shortDays } from '../../lib/planStops';
import { useT } from '../../i18n';
import { format } from 'date-fns';
import { appPath } from '../host';
import { useAppContent } from '../useAppContent';
import { useHomeItems } from '../home/useHomeItems';
import Headline from '../pages/Headline';
import { PageBody } from '../pages/PageHeader';
import { ExpandedMissing, ExpandedSkeleton } from '../pages/ExpandedCard';
import PlanView from './PlanView';

/*
 * /plan/:code: a plan from Ask Newbi, opened from a friend's link. The stops are in the
 * link (src/lib/planLink.js) and everything about them is read fresh, so times and prices
 * are today's. A show that is over or was taken down drops out, and the page says so.
 */
const PlanPage = () => {
    const t = useT();
    const { code } = useParams();
    const location = useStableLocation();
    useAppContent();
    const { items, loaded } = useHomeItems(location);
    const stops = useMemo(() => readPlanCode(code), [code]);
    const cards = useMemo(() => findStops(stops, items).filter(x => x.to).map(thing => ({ thing, why: '', me: null })), [stops, items]);
    const when = shortDays(cards.filter(c => c.thing.when).map(c => format(c.thing.when, 'yyyy-MM-dd')));
    const gone = stops.length - cards.length;
    useDynamicMeta({ page: 'plan', ...(when ? { title: t('A plan for {when}', { when }) } : {}) });

    if (!loaded && gone > 0) return <PageBody><div className="mx-auto max-w-2xl"><ExpandedSkeleton /></div></PageBody>;
    if (!cards.length) {
        return (
            <PageBody>
                <ExpandedMissing
                    title={t('This plan isn’t on any more')}
                    message={t('Its shows are over or no longer listed, or the link is cut short.')}
                    action={<Button to={appPath('/explore')}>{t('See what’s on')}</Button>}
                />
            </PageBody>
        );
    }
    return (
        <PageBody>
            <div className="mx-auto flex max-w-2xl flex-col gap-7">
                <Headline before={t('A plan for')} word={when || t('a night out')} />
                <PlanView cards={cards} titled />
                {gone > 0 && <p className="text-[14px] text-gray-600 dark:text-zinc-400">{gone === 1 ? t('One show from this plan is over or no longer listed.') : t('{n} shows from this plan are over or no longer listed.', { n: gone })}</p>}
                <Button variant="secondary" to={appPath('/explore')} className="self-start">{t('See what else is on')}</Button>
            </div>
        </PageBody>
    );
};

export default PlanPage;

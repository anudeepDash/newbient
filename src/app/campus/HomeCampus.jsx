import React from 'react';
import { useT } from '../../i18n';
import { appPath } from '../host';
import { PosterGrid } from '../explore/Listing';
import { SectionHeader } from '../pages/parts';
import { studentShows } from './campusRows';
import { PriceCard } from './PriceCard';

/* On Home, for a verified student: up to four student prices, then shows listed for students. Gone when there's neither. */
const HomeCampus = ({ home, items, city }) => {
    const t = useT();
    const prices = home.prices.filter(p => p.left !== 0).slice(0, 4);
    const shows = studentShows({ items, city, priced: home.prices.map(p => p.id) }).slice(0, 4 - prices.length);
    if (!prices.length && !shows.length) return null;
    return (
        <section className="space-y-3">
            <SectionHeader title={t('For students')} to={appPath('/campus')} linkLabel="Open Campus" />
            {prices.length > 0 && <div className="grid grid-cols-2 gap-x-4 gap-y-6 sm:grid-cols-3 lg:grid-cols-4">{prices.map(p => <PriceCard key={p.id} p={p} />)}</div>}
            {shows.length > 0 && <PosterGrid items={shows} withCity />}
        </section>
    );
};

export default HomeCampus;

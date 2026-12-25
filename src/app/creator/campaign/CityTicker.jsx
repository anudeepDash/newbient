import React from 'react';
import { cn } from '../../../lib/utils';
import { useT } from '../../../i18n';

/*
 * A campaign's cities on one moving line, like a tour ticker. Your own city is in green.
 * The moving copies are hidden from screen readers, which get the plain list. With reduced
 * motion it stands still and swipes sideways instead (.city-ticker in index.css).
 */
const CityTicker = ({ cities = [], mine = null }) => {
    const t = useT();
    if (cities.length < 2) return null;
    // Short lists repeat, so one half of the strip is always wider than the card.
    const times = Math.max(1, Math.ceil(10 / cities.length));
    const strip = Array.from({ length: times * 2 }, (_, copy) => cities.map(city => ({ city, copy }))).flat();
    const fade = 'linear-gradient(to right, transparent, #000 9%, #000 91%, transparent)';
    return (
        <div>
            <p className="sr-only">{t('Cities')}: {cities.join(', ')}</p>
            <div aria-hidden="true" className="city-ticker -mx-5 overflow-hidden py-1 sm:-mx-7" style={{ WebkitMaskImage: fade, maskImage: fade }}>
                <ul className="city-ticker-strip flex w-max items-center" style={{ animationDuration: `${cities.length * times * 3}s` }}>
                    {strip.map(({ city, copy }, i) => (
                        <li key={i} data-copy={copy || undefined} className="flex shrink-0 items-center whitespace-nowrap font-heading text-[17px] font-extrabold uppercase tracking-[-0.01em]">
                            <span className={cn(city === mine ? 'text-emerald-700 dark:text-neon-green' : 'text-gray-900 dark:text-white')}>{city}</span>
                            <span className="mx-3 h-1.5 w-1.5 rotate-45 bg-emerald-600 dark:bg-neon-green" />
                        </li>
                    ))}
                </ul>
            </div>
        </div>
    );
};

export default CityTicker;

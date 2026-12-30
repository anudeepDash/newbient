import React, { useState } from 'react';
import MapPin from '../../icons/map-pin';
import Navigation from '../../icons/navigation';
import Globe from '../../icons/globe';
import Check from '../../icons/check';
import { Sheet } from '../../components/app';
import { useT } from '../../i18n';

/*
 * Choose what "near you" means on Explore: use this device's location (the
 * browser asks, and only because this was tapped), everywhere, or a city.
 * near: useNearCity(). cities: [{ name, count }], the ones with something on.
 */

const ERRORS = {
    blocked: 'Location is off for this site. Turn it on in your browser’s settings, or pick a city below.',
    far: 'We couldn’t match your location to a city. Pick one below.',
    failed: 'We couldn’t get your location. Try again, or pick a city below.',
};

const CityRow = ({ icon: Icon, label, note, on, onClick }) => (
    <li>
        <button type="button" onClick={onClick} aria-pressed={on} className="flex w-full items-center gap-3 py-3.5 text-left text-[16px] font-semibold">
            <Icon size={17} className="shrink-0 text-gray-400" />
            <span className="min-w-0 flex-1 truncate">{label}</span>
            {note && <span className="shrink-0 text-[13px] font-medium text-gray-500 dark:text-zinc-400">{note}</span>}
            {on && <Check size={18} className="shrink-0 text-emerald-600 dark:text-neon-green" />}
        </button>
    </li>
);

const CitySheet = ({ open, onClose, near, cities }) => {
    const t = useT();
    const choose = (c) => { near.pick(c); onClose(); };
    // The city you're in (or picked) is always here, even with nothing on there yet.
    const extra = [...new Set([near.city, near.guessed])].filter(c => c && !cities.some(x => x.name === c));
    const everyCity = [...extra.map(name => ({ name, count: 0 })), ...cities];
    // A long list of cities gets a box to find one.
    const [find, setFind] = useState('');
    const rows = everyCity.filter(c => c.name.toLowerCase().includes(find.trim().toLowerCase()));
    return (
        <Sheet open={open} onClose={onClose} title={t('Choose your city')}>
            <button
                type="button"
                disabled={near.locating}
                onClick={async () => { if (await near.locate()) onClose(); }}
                className="flex w-full items-center gap-3 rounded-2xl bg-emerald-500/10 p-3.5 text-left ring-1 ring-inset ring-emerald-500/20 transition-transform active:scale-[0.985] disabled:opacity-70 dark:bg-neon-green/[0.08] dark:ring-neon-green/25"
            >
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-neon-green text-black"><Navigation size={17} /></span>
                <span className="min-w-0">
                    <span className="block text-[16px] font-bold">{near.locating ? t('Finding your city…') : t('Use my location')}</span>
                    <span className="block text-[13px] leading-snug text-gray-600 dark:text-zinc-400">{t('Your exact location stays on this device.')}</span>
                </span>
            </button>
            {near.error && <p role="alert" className="mt-2.5 text-[13px] font-semibold text-red-600 dark:text-red-400">{t(ERRORS[near.error])}</p>}
            {everyCity.length > 10 && (
                <input
                    type="search"
                    value={find}
                    onChange={e => setFind(e.target.value)}
                    placeholder={t('Find a city')}
                    aria-label={t('Find a city')}
                    className="mt-3 h-11 w-full rounded-xl bg-black/[0.04] px-4 text-[16px] outline-none ring-1 ring-inset ring-black/[0.08] focus:ring-2 focus:ring-emerald-500/70 dark:bg-white/[0.06] dark:ring-white/[0.1] dark:focus:ring-neon-green/70"
                />
            )}
            <ul className="mt-2 divide-y divide-black/[0.05] dark:divide-white/[0.06]">
                <CityRow icon={Globe} label={t('All cities')} on={!near.city} onClick={() => choose('')} />
                {rows.map(({ name, count }) => (
                    <CityRow
                        key={name}
                        icon={MapPin}
                        label={name}
                        note={count ? t('{count} on', { count }) : t('Nothing yet')}
                        on={near.city === name}
                        onClick={() => choose(name)}
                    />
                ))}
            </ul>
        </Sheet>
    );
};

export default CitySheet;

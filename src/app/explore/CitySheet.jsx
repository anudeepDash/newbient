import React, { useEffect, useState } from 'react';
import MapPin from '../../icons/map-pin';
import Navigation from '../../icons/navigation';
import Globe from '../../icons/globe';
import Check from '../../icons/check';
import { Sheet } from '../../components/app';
import { ALL_CITIES } from '../../lib/cityGeo';
import { useT } from '../../i18n';

/*
 * Choose what "near you" means on Explore: use this device's location (the
 * browser asks, and only because this was tapped), everywhere, or any city:
 * the ones with something on first, then the rest.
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
    // The city you're in (or picked) stays near the top, even with nothing on there yet.
    const listed = new Set(cities.map(c => c.name));
    const mine = [...new Set([near.city, near.guessed])].filter(c => c && !listed.has(c));
    const rest = ALL_CITIES.filter(c => !listed.has(c) && !mine.includes(c));
    const [find, setFind] = useState('');
    useEffect(() => { if (open) setFind(''); }, [open]);
    const wanted = find.trim().toLowerCase();
    const match = (name) => !wanted || name.toLowerCase().includes(wanted);
    const rows = [...cities, ...[...mine, ...rest].map(name => ({ name, count: 0 }))].filter(c => match(c.name));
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
            <input
                type="search"
                value={find}
                onChange={e => setFind(e.target.value)}
                placeholder={t('Find a city')}
                aria-label={t('Find a city')}
                className="mt-3 h-11 w-full rounded-xl bg-black/[0.04] px-4 text-[16px] outline-none ring-1 ring-inset ring-black/[0.08] focus:ring-2 focus:ring-emerald-500/70 dark:bg-white/[0.06] dark:ring-white/[0.1] dark:focus:ring-neon-green/70"
            />
            <ul className="mt-2 divide-y divide-black/[0.05] dark:divide-white/[0.06]">
                {!wanted && <CityRow icon={Globe} label={t('All cities')} on={!near.city} onClick={() => choose('')} />}
                {rows.map(({ name, count }) => (
                    <CityRow
                        key={name}
                        icon={MapPin}
                        label={name}
                        note={count ? t('{count} on', { count }) : null}
                        on={near.city === name}
                        onClick={() => choose(name)}
                    />
                ))}
            </ul>
            {!rows.length && <p className="py-6 text-center text-[15px] text-gray-600 dark:text-zinc-400">{t('We don’t know that city yet. Try the nearest big one.')}</p>}
        </Sheet>
    );
};

export default CitySheet;

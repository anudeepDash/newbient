import { useCallback, useEffect, useState } from 'react';
import { cityLabelOf, nearestCity } from '../../lib/cityGeo';

/*
 * The city Explore puts first, and how we know it. In order:
 *   picked    chosen here before (kept on this device; "All cities" is kept too)
 *   exact     this browser already lets us use its location
 *   profile   the city on your profile
 *   rough     worked out from the internet connection (/api/forms?type=near-city)
 *
 * Opening Explore never brings up the browser's location question: that comes
 * only from tapping "Use my location". The exact position stays on the device;
 * it is turned into a city name right here and then dropped.
 */

const KEY = 'nb-explore-city';
const EVERYWHERE = '*';
const read = () => { try { return localStorage.getItem(KEY) || ''; } catch { return ''; } };
const save = (v) => { try { localStorage.setItem(KEY, v); } catch { /* private mode */ } };

/* Dev server only: a stand-in for the connection's city, which only Vercel can tell us. */
const devCity = () => { try { return import.meta.env.DEV ? sessionStorage.getItem('nb-sample-city') : null; } catch { return null; } };

let roughAsk = null;
const roughCity = () => {
    if (!roughAsk) {
        roughAsk = devCity() ? Promise.resolve(devCity()) : fetch('/api/forms?type=near-city')
            .then(r => (r.ok ? r.json() : null))
            .then(d => d?.city || '')
            .catch(() => '');
    }
    return roughAsk;
};

const position = () => new Promise((resolve, reject) => {
    if (!navigator.geolocation) return reject(new Error('unsupported'));
    // A city is all we need: no GPS, and a fix from the last half hour will do.
    return navigator.geolocation.getCurrentPosition(resolve, reject, { enableHighAccuracy: false, timeout: 10000, maximumAge: 30 * 60 * 1000 });
});
const exactCity = async () => {
    const { coords } = await position();
    return nearestCity(coords.latitude, coords.longitude);
};

export const useNearCity = (profileCity) => {
    const [picked, setPicked] = useState(read);
    const [exact, setExact] = useState('');
    const [rough, setRough] = useState('');
    const [locating, setLocating] = useState(false);
    const [error, setError] = useState(null); // 'blocked' | 'far' | 'failed'

    useEffect(() => {
        if (picked) return undefined;
        let alive = true;
        // Only when this browser has already said yes; asking about the permission shows nothing.
        navigator.permissions?.query({ name: 'geolocation' })
            .then(p => (p.state === 'granted' ? exactCity() : null))
            .then(c => { if (alive && c) setExact(c); })
            .catch(() => { /* not supported: the other ways still work */ });
        if (!profileCity) roughCity().then(c => { if (alive && c) setRough(cityLabelOf(c)); });
        return () => { alive = false; };
    }, [picked, profileCity]);

    /* A city, or '' for everywhere. */
    const pick = useCallback((c) => {
        const v = c || EVERYWHERE;
        setPicked(v);
        setError(null);
        save(v);
    }, []);

    /* "Use my location": the browser asks, then the city is picked. Resolves true when it worked. */
    const locate = useCallback(async () => {
        setLocating(true);
        setError(null);
        try {
            const c = await exactCity();
            if (c) { pick(c); return true; }
            setError('far');
        } catch (e) {
            setError(e?.code === 1 ? 'blocked' : 'failed');
        } finally {
            setLocating(false);
        }
        return false;
    }, [pick]);

    const guessed = exact || cityLabelOf(profileCity) || rough;
    return {
        city: picked === EVERYWHERE ? '' : cityLabelOf(picked) || guessed,
        guessed,
        pick,
        locate,
        locating,
        error,
    };
};
